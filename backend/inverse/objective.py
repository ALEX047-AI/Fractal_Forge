"""Objective function of the inverse problem.

For a candidate parameter vector the fractal is computed *in the target's
viewport* at the search resolution, and compared with the target mask.

loss = ½ (1 − Dice_W(S, T̃)) + ½ (1 − IoU_W(M, T))  +  w_c · complexity

* ``M`` — candidate mask (bounded orbits), ``T`` — target mask;
* ``S`` — soft membership of the candidate: 1 inside, ``(ln(1+μ)/ln(1+N))⁴`` outside
  (μ = smooth escape time, N = iteration limit) — it makes the loss landscape
  informative where the masks still do not overlap;
* ``T̃`` — the target blurred with a Gaussian (σ = 1 px);
* ``Dice_W`` / ``IoU_W`` — weighted soft Dice and IoU (Σ W·…), so the loss does not
  depend on how much of the image the structure covers (a small target is not
  "matched" by an empty candidate);
* ``W`` — weight map: ``global`` everywhere, ``roi`` in the region of interest,
  ``protected`` in protected areas (protected wins where they overlap).

With ``align = "similarity"`` the candidate is first rendered in a canonical view
and moved/scaled so that its centroid and RMS radius coincide with the
target's — the search then ignores the unknown position and scale of an
uploaded picture (rotation is not compensated).
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np
from scipy import ndimage

from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams, compute_field
from . import families

DEFAULT_WEIGHTS = {"roi": 4.0, "protected": 4.0, "global": 1.0, "complexity": 0.01}
CANONICAL_SPAN = 3.2


class BudgetExhausted(Exception):
    pass


def weight_map(shape: tuple[int, int], roi: np.ndarray | None, protected: np.ndarray | None,
               weights: dict[str, float]) -> np.ndarray:
    w = np.full(shape, float(weights.get("global", 1.0)), np.float64)
    if roi is not None and roi.any():
        w[roi] = float(weights.get("roi", 4.0))
    if protected is not None and protected.any():
        w[protected] = float(weights.get("protected", 4.0))
    if w.sum() <= 0:
        raise ValueError("Сумма весов должна быть положительной")
    return w


def moments(mask: np.ndarray) -> tuple[float, float, float] | None:
    """Centroid (x, y) and RMS radius in pixels, or None for an empty mask."""
    ys, xs = np.nonzero(mask)
    if xs.size == 0:
        return None
    cx, cy = xs.mean() + 0.5, ys.mean() + 0.5
    r = math.sqrt(((xs + 0.5 - cx) ** 2 + (ys + 0.5 - cy) ** 2).mean())
    return cx, cy, max(r, 0.5)


@dataclass
class Problem:
    target: np.ndarray                      # bool (r, r) at search resolution
    view: dict[str, float]
    base: dict[str, Any]
    roi: np.ndarray | None = None
    protected: np.ndarray | None = None
    weights: dict[str, float] = field(default_factory=lambda: dict(DEFAULT_WEIGHTS))
    align: str = "none"
    budget: int = 1500
    token: CancelToken = NEVER
    use_fast: bool = True
    evaluations: int = 0
    history: list[tuple[str, tuple[float, ...], float, int]] = field(default_factory=list)
    _targets: dict[int, tuple[np.ndarray, np.ndarray, np.ndarray]] = field(default_factory=dict)
    _tmoments: dict[int, Any] = field(default_factory=dict)

    def __post_init__(self) -> None:
        if self.align not in ("none", "similarity"):
            raise ValueError("align: none или similarity")
        self.weights = {**DEFAULT_WEIGHTS, **(self.weights or {})}

    # ---------------------------------------------------------------- targets per resolution
    def _at(self, res: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        if res not in self._targets:
            from .masks import resize_mask
            t = resize_mask(self.target, res, res)
            roi = resize_mask(self.roi, res, res) if self.roi is not None else None
            prot = resize_mask(self.protected, res, res) if self.protected is not None else None
            w = weight_map(t.shape, roi, prot, self.weights)
            soft = ndimage.gaussian_filter(t.astype(np.float64), 1.0 * res / max(self.target.shape[0], 1) + 0.5)
            self._targets[res] = (t, soft, w)
            self._tmoments[res] = moments(t)
        return self._targets[res]

    # ---------------------------------------------------------------- candidate rendering
    def candidate_view(self, fid: str, values: dict[str, float], res: int) -> dict[str, float]:
        """Viewport in which the candidate is rendered (differs from the target view only when aligned)."""
        if self.align == "none":
            return dict(self.view)
        self._at(res)
        tm = self._tmoments[res]
        params = families.build_params(fid, self.base, values)
        params.update(center_x=0.0, center_y=0.0, span=CANONICAL_SPAN, rotation=0.0)
        m = compute_field(FractalParams.from_dict(params), res, res, self.token, use_fast=self.use_fast).inside
        cm = moments(m)
        if tm is None or cm is None:
            return {"center_x": 0.0, "center_y": 0.0, "span": CANONICAL_SPAN, "rotation": 0.0}
        k = tm[2] / cm[2]                       # target pixels per candidate pixel
        px = CANONICAL_SPAN / res               # world units per candidate pixel
        # candidate pixel that must land in the centre of the target image
        ccx = cm[0] + (res / 2 - tm[0]) / k
        ccy = cm[1] + (res / 2 - tm[1]) / k
        return {"center_x": (ccx - res / 2) * px, "center_y": -(ccy - res / 2) * px,
                "span": CANONICAL_SPAN / k, "rotation": 0.0}

    def render(self, fid: str, values: dict[str, float], res: int) -> tuple[np.ndarray, np.ndarray, dict[str, float]]:
        view = self.candidate_view(fid, values, res)
        params = families.build_params(fid, self.base, values)
        params.update(view)
        inside, soft, _ = self.render_params(params, res)
        return inside, soft, view

    def render_params(self, params: dict[str, Any], res: int) -> tuple[np.ndarray, np.ndarray, None]:
        """Mask and soft membership of an explicit parameter set (already containing its view)."""
        p = FractalParams.from_dict(params)
        f = compute_field(p, res, res, self.token, use_fast=self.use_fast)
        inside = f.inside
        if f.kind == "escape":
            n = max(int(f.max_iter), 1)
            soft_out = np.clip(np.log1p(np.maximum(f.value, 0.0)) / math.log1p(n), 0.0, 1.0) ** 4
            soft = np.where(inside, 1.0, soft_out)
        else:
            soft = inside.astype(np.float64)
        return inside, soft, None

    def loss_of(self, fid: str, inside: np.ndarray, soft: np.ndarray, res: int) -> float:
        return self.loss_raw(inside, soft, res) + self.weights["complexity"] * families.get(fid)["complexity"]

    def loss_raw(self, inside: np.ndarray, soft: np.ndarray, res: int) -> float:
        t, tsoft, w = self._at(res)
        den = float((w * (soft + tsoft)).sum())
        sdice = 2.0 * float((w * soft * tsoft).sum()) / den if den > 0 else 1.0
        union = float(w[inside | t].sum())
        wiou = float(w[inside & t].sum()) / union if union > 0 else 1.0
        return 0.5 * (1.0 - sdice) + 0.5 * (1.0 - wiou)

    def evaluate(self, fid: str, values: dict[str, float], res: int, count: bool = True) -> float:
        if count:
            if self.evaluations >= self.budget:
                raise BudgetExhausted
            self.token.check()
        inside, soft, _ = self.render(fid, values, res)
        loss = self.loss_of(fid, inside, soft, res)
        if count:
            self.evaluations += 1
            self.history.append((fid, tuple(values[n] for n, _, _ in families.get(fid)["params"]), loss, res))
            self.token.progress(min(0.98, self.evaluations / max(self.budget, 1)))
        return loss
