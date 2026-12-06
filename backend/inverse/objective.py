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

Escape-time hinge (used only to *steer* the final polishing, never to rank)
------------------------------------------------------------------------------
The mask is a level set of the escape time: a pixel is inside exactly when its
orbit survives ``N`` iterations, i.e. (up to the smoothing correction) when the
smooth escape time ``μ`` exceeds ``N + 1``.  For parameters close to the
boundary of the Mandelbrot set the set has almost no interior, the mask is a
thin "halo" of slowly escaping points and its IoU with the target collapses
for |Δc| ≈ 10⁻⁵ already (docs/INVERSE_FRACTAL_DESIGN.md, E06).  The binary loss
is then a narrow spike that no derivative-free optimiser can find.  The hinge

    H(c) = Σ W·[T]·max(0, ln(N+1) − ln μ_c) + Σ W·[¬T]·max(0, ln μ_c − ln(N+1))
           ─────────────────────────────────────────────────────────────────────
                                    Σ W·[T]

measures, in log-escape-time, how far every pixel is from the side of the
threshold the target asks for.  ``μ_c`` is continuous in ``c``, so ``H`` is
continuous; ``H = 0`` exactly when the candidate mask equals the target, so the
global minimum is not shifted.  To grade pixels that the candidate keeps
*inside* but the target wants *outside*, ``μ_c`` is computed with
``HINGE_ITER_FACTOR · N`` iterations (points still bounded then get
``μ = HINGE_ITER_FACTOR · N + 1``).

With ``align = "similarity"`` the candidate is first rendered in a canonical view
and moved/scaled so that its centroid and RMS radius coincide with the
target's — the search then ignores the unknown position and scale of an
uploaded picture (rotation is not compensated).
"""

from __future__ import annotations

import dataclasses
import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np
from scipy import ndimage

from ..config import LIMITS
from ..core import registry
from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams, compute_field
from ..errors import FFError
from . import families
from .masks import resize_mask

DEFAULT_WEIGHTS = {"roi": 4.0, "protected": 4.0, "global": 1.0, "complexity": 0.01}
CANONICAL_SPAN = 3.2
#: iteration multiplier of the escape-time field used by the hinge objective
HINGE_ITER_FACTOR = 2


class BudgetExhausted(Exception):  # noqa: N818 - a control-flow signal, not an error
    pass


def weight_map(
    shape: tuple[int, int], roi: np.ndarray | None, protected: np.ndarray | None, weights: dict[str, float]
) -> np.ndarray:
    w = np.full(shape, float(weights.get("global", 1.0)), np.float64)
    if roi is not None and roi.any():
        w[roi] = float(weights.get("roi", 4.0))
    if protected is not None and protected.any():
        w[protected] = float(weights.get("protected", 4.0))
    if w.sum() <= 0:
        raise FFError("inv_weights_sum")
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
    target: np.ndarray  # bool (r, r) at search resolution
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
            raise FFError("inv_align")
        self.weights = {**DEFAULT_WEIGHTS, **(self.weights or {})}

    # ---------------------------------------------------------------- targets per resolution
    def _at(self, res: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        if res not in self._targets:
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
        k = tm[2] / cm[2]  # target pixels per candidate pixel
        px = CANONICAL_SPAN / res  # world units per candidate pixel
        # candidate pixel that must land in the centre of the target image
        ccx = cm[0] + (res / 2 - tm[0]) / k
        ccy = cm[1] + (res / 2 - tm[1]) / k
        return {
            "center_x": (ccx - res / 2) * px,
            "center_y": -(ccy - res / 2) * px,
            "span": CANONICAL_SPAN / k,
            "rotation": 0.0,
        }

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

    def hinge_raw(self, mu: np.ndarray, n_iter: int, res: int) -> float:
        """Escape-time hinge ``H`` (see the module docstring) of a smooth escape-time field ``mu``."""
        t, _, w = self._at(res)
        thr = math.log(n_iter + 1.0)
        lm = np.log(np.maximum(mu, 1.0))
        pen = np.where(t, np.maximum(thr - lm, 0.0), np.maximum(lm - thr, 0.0))
        den = float(w[t].sum()) or float(w.sum())
        return float((w * pen).sum()) / den

    def hinge_iterations(self) -> int:
        """Iteration limit of the extended escape-time render (0 when it would not exceed ``N``)."""
        n = int(FractalParams.from_dict({"fractal": "julia", **self.base}).max_iter)
        n_ext = min(int(LIMITS.max_iter), HINGE_ITER_FACTOR * n)
        return n_ext if n_ext > n else 0

    def supports_hinge(self, fid: str) -> bool:
        """Whether the family has a smooth escape-time field (and the hinge is informative)."""
        return self.hinge_iterations() > 0 and registry.kind_of(families.get(fid)["fixed"]["fractal"]) == "escape"

    def evaluate_hinge(self, fid: str, values: dict[str, float], res: int) -> tuple[float, float] | None:
        """One counted evaluation returning ``(hinge, loss)``; ``None`` if the family has no escape time.

        The standard ``loss`` (from the regular ``N``-iteration render) is what is
        recorded in the history, so candidates are always ranked by the same
        objective as the rest of the search; the hinge only guides the optimiser.
        """
        if self.evaluations >= self.budget:
            raise BudgetExhausted
        self.token.check()
        view = self.candidate_view(fid, values, res)
        params = families.build_params(fid, self.base, values)
        params.update(view)
        p = FractalParams.from_dict(params)
        n_ext = self.hinge_iterations()
        if not self.supports_hinge(fid):
            return None
        inside, soft, _ = self.render_params(params, res)
        loss = self.loss_of(fid, inside, soft, res)
        ext = compute_field(dataclasses.replace(p, max_iter=n_ext), res, res, self.token, use_fast=self.use_fast)
        mu = np.where(ext.inside, n_ext + 1.0, np.nan_to_num(ext.value.astype(np.float64), nan=n_ext + 1.0))
        hinge = self.hinge_raw(mu, int(p.max_iter), res)
        self.evaluations += 1
        self.history.append((fid, tuple(values[n] for n, _, _ in families.get(fid)["params"]), loss, res))
        self.token.progress(min(0.98, self.evaluations / max(self.budget, 1)))
        return hinge, loss

    def evaluate_with_iou(self, fid: str, values: dict[str, float], res: int) -> tuple[float, float]:
        """Counted evaluation that also returns the plain mask IoU with the target at ``res``."""
        if self.evaluations >= self.budget:
            raise BudgetExhausted
        self.token.check()
        inside, soft, _ = self.render(fid, values, res)
        loss = self.loss_of(fid, inside, soft, res)
        t = self._at(res)[0]
        union = np.count_nonzero(inside | t)
        iou = np.count_nonzero(inside & t) / union if union else 1.0
        self.evaluations += 1
        self.history.append((fid, tuple(values[n] for n, _, _ in families.get(fid)["params"]), loss, res))
        self.token.progress(min(0.98, self.evaluations / max(self.budget, 1)))
        return loss, float(iou)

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
