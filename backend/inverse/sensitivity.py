"""Sensitivity of a Julia mask to the parameter: the numbers behind benchmark E06.

Run::

    python -m backend.inverse.sensitivity --out docs/data/inverse_e06_sensitivity.json

For c = −0.8 + 0.156i (benchmark E06, N = 200, R = 4, span 3.2) it measures

* where the critical orbit escapes (c ∉ M ⇔ the orbit of 0 escapes);
* how the mask coverage depends on the iteration limit N;
* mask IoU with the target versus |Δc| at 96 and 192 px (8 directions per radius);
* the regular search loss and the escape-time hinge (objective.py) versus |Δc|
  at the search (96 px) and output (192 px) resolutions;
* plain Nelder–Mead on the 192-px hinge from four starts (how wide its funnel is);

so the failure mode of the binary objective (a needle of width ≈ 10⁻⁸ in c)
and the funnel of the hinge are documented by measured values only.
"""

from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
from typing import Any

import numpy as np
from scipy import optimize

from .. import ENGINE_VERSION
from .masks import mask_from_params, resize_mask
from .metrics import iou
from .objective import Problem
from .search import ALGORITHM_NAME, ALGORITHM_VERSION

VIEW = {"center_x": 0.0, "center_y": 0.0, "span": 3.2, "rotation": 0.0}
BASE = {"max_iter": 200, "escape_radius": 4.0}
TRUTH = complex(-0.8, 0.156)
#: the parameter returned by the multilevel search before the hinge polishing (benchmark JSON of v1.0)
FOUND_V10 = complex(-0.800597203, 0.1516221847)
RADII = (0.0, 1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 3e-3, 1e-2)


def _mask(c: complex, res: int, max_iter: int = 200) -> np.ndarray:
    p = {"fractal": "julia", "c_re": c.real, "c_im": c.imag, **VIEW, **BASE, "max_iter": max_iter}
    return mask_from_params(p, res, res)


def critical_escape(c: complex, limit: int = 100_000) -> int | None:
    """Iteration at which the orbit of 0 leaves |z| ≤ 2 (None if it stays bounded up to ``limit``)."""
    z = 0j
    for k in range(1, limit + 1):
        z = z * z + c
        if abs(z) > 2.0:
            return k
    return None


def _ring(radius: float) -> list[complex]:
    return [TRUTH + radius * complex(math.cos(a * math.pi / 4), math.sin(a * math.pi / 4)) for a in range(8)]


def _stats(values: list[float]) -> dict[str, float]:
    return {"min": float(min(values)), "mean": float(np.mean(values)), "max": float(max(values))}


#: starts of the hinge descent: the v1.0 result and points 0.01, 0.02 and 0.036 away from the truth
DESCENT_STARTS = (FOUND_V10, TRUTH + 0.01, TRUTH + 0.02j, TRUTH + complex(-0.03, 0.02))


def _descent(prob: Problem, target: np.ndarray, start: complex, maxfev: int = 300) -> dict[str, Any]:
    """Plain Nelder–Mead on the 192-px hinge in (c_re, c_im) from ``start`` (radius of the funnel)."""

    def f(x: np.ndarray) -> float:
        out = prob.evaluate_hinge("julia", {"c_re": float(x[0]), "c_im": float(x[1])}, 192)
        assert out is not None
        return out[0]

    x0 = np.array([start.real, start.imag])
    simplex = np.vstack([x0, x0 + np.array([0.005, 0.0]), x0 + np.array([0.0, 0.005])])
    r = optimize.minimize(
        f,
        x0,
        method="Nelder-Mead",
        options={"initial_simplex": simplex, "xatol": 1e-11, "fatol": 1e-12, "maxfev": maxfev},
    )
    c = complex(float(r.x[0]), float(r.x[1]))
    return {
        "start_error": abs(start - TRUTH),
        "final_error": abs(c - TRUTH),
        "hinge": float(r.fun),
        "iou_192": iou(target, _mask(c, 192)),
        "evaluations": int(r.nfev),
    }


def run() -> dict[str, Any]:
    target = _mask(TRUTH, 192)
    out: dict[str, Any] = {
        "truth": [TRUTH.real, TRUTH.imag],
        "engine": ENGINE_VERSION,
        "algorithm": {"name": ALGORITHM_NAME, "version": ALGORITHM_VERSION},
        "critical_orbit_escape_iteration": critical_escape(TRUTH),
        "coverage_vs_max_iter": [
            {
                "max_iter": n,
                "coverage": float(_mask(TRUTH, 192, n).mean()),
                "iou_with_n200": iou(target, _mask(TRUTH, 192, n)),
            }
            for n in (50, 100, 200, 400, 800, 1600)
        ],
        "rings": [],
    }
    # the search compares 96-px renders with the 192-px target box-downsampled to 96 px
    t96 = resize_mask(target, 96, 96)
    probs = {res: Problem(target, VIEW, dict(BASE), budget=10**9) for res in (96, 192)}
    for radius in RADII:
        pts = _ring(radius) if radius > 0 else [TRUTH]
        row: dict[str, Any] = {"radius": radius}
        row["iou_192"] = _stats([iou(target, _mask(c, 192)) for c in pts])
        row["iou_96_rendered"] = _stats([iou(_mask(TRUTH, 96), _mask(c, 96)) for c in pts])
        row["iou_96_vs_downsampled_target"] = _stats([iou(t96, _mask(c, 96)) for c in pts])
        for res, prob in probs.items():
            hinge, loss = zip(
                *(prob.evaluate_hinge("julia", {"c_re": c.real, "c_im": c.imag}, res) for c in pts), strict=True
            )
            row[f"loss_{res}"] = _stats(list(loss))
            row[f"hinge_{res}"] = _stats(list(hinge))
        out["rings"].append(row)
    out["hinge_descent"] = [_descent(probs[192], target, start) for start in DESCENT_STARTS]
    found = {"c_re": FOUND_V10.real, "c_im": FOUND_V10.imag}
    out["found_v1_0"] = {
        "c": [FOUND_V10.real, FOUND_V10.imag],
        "param_error": abs(FOUND_V10 - TRUTH),
        "iou_192": iou(target, _mask(FOUND_V10, 192)),
        "loss_96": probs[96].evaluate("julia", found, 96, count=False),
        "loss_192": probs[192].evaluate("julia", found, 192, count=False),
    }
    return out


def main() -> None:  # pragma: no cover - CLI
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/data/inverse_e06_sensitivity.json")
    a = ap.parse_args()
    res = run()
    Path(a.out).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    for r in res["rings"]:
        print(r["radius"], r["iou_192"]["mean"], r["loss_96"]["min"], r["hinge_192"]["mean"])


if __name__ == "__main__":  # pragma: no cover
    main()
