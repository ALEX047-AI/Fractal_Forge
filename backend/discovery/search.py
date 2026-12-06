"""Reproducible parameter search for visually/structurally rich fractals.

Two strategies with the same evaluation budget:

* ``random`` — uniform (or log-uniform) sampling inside the ranges;
* ``evolution`` — (mu + lambda) evolution strategy: 30 % of the budget is random
  initialisation, then Gaussian mutations around the current elite with a step
  size that shrinks over time.

The random generator is ``numpy.random.default_rng(seed)``; with the same seed,
ranges, weights and budget the run is bit-for-bit reproducible.
Found structures are *candidates* ranked by the measurable criteria in
``metrics.py`` — not proofs of new mathematical objects.
"""

from __future__ import annotations

import base64
import io
import math
import time
from typing import Any

import numpy as np
from PIL import Image

from .. import ENGINE_VERSION
from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams, compute_field
from ..errors import FFError, render
from ..render.colorize import ColorParams, colorize
from .metrics import DEFAULT_WEIGHTS, evaluate, metrics_info

# name: (lo, hi, scale, type)
DEFAULT_SPACES: dict[str, dict[str, list[Any]]] = {
    "julia": {"c_re": [-1.6, 0.6, "lin", "float"], "c_im": [-1.1, 1.1, "lin", "float"]},
    "multijulia": {
        "c_re": [-1.2, 1.2, "lin", "float"],
        "c_im": [-1.2, 1.2, "lin", "float"],
        "power": [2.0, 7.0, "lin", "int"],
    },
    "mandelbrot": {
        "center_x": [-2.0, 0.5, "lin", "float"],
        "center_y": [-1.2, 1.2, "lin", "float"],
        "span": [0.0005, 0.5, "log", "float"],
    },
    "burningship": {
        "center_x": [-2.0, 1.2, "lin", "float"],
        "center_y": [-2.0, 0.8, "lin", "float"],
        "span": [0.001, 1.0, "log", "float"],
    },
    "tricorn": {
        "center_x": [-1.8, 0.8, "lin", "float"],
        "center_y": [-1.2, 1.2, "lin", "float"],
        "span": [0.001, 1.0, "log", "float"],
    },
    "multibrot": {
        "power": [2.0, 9.0, "lin", "float"],
        "center_x": [-1.2, 1.2, "lin", "float"],
        "center_y": [-1.2, 1.2, "lin", "float"],
        "span": [0.01, 2.5, "log", "float"],
    },
    "phoenix": {
        "c_re": [0.2, 0.7, "lin", "float"],
        "c_im": [-0.3, 0.3, "lin", "float"],
        "phoenix_re": [-0.8, 0.0, "lin", "float"],
        "phoenix_im": [-0.3, 0.3, "lin", "float"],
    },
    "newton": {
        "relax_re": [0.3, 2.0, "lin", "float"],
        "relax_im": [-1.0, 1.0, "lin", "float"],
        "newton_degree": [3, 8, "lin", "int"],
    },
}

STRATEGIES = ("random", "evolution")


def _validate_space(space: dict[str, list[Any]]) -> dict[str, tuple[float, float, str, str]]:
    out = {}
    if not space:
        raise FFError("disc_empty_space")
    for k, v in space.items():
        if k not in FractalParams.__dataclass_fields__:
            raise FFError("disc_unknown_param", name=k)
        lo, hi = float(v[0]), float(v[1])
        scale = v[2] if len(v) > 2 else "lin"
        typ = v[3] if len(v) > 3 else "float"
        if not (math.isfinite(lo) and math.isfinite(hi) and lo < hi):
            raise FFError("disc_bad_range", name=k)
        if scale == "log" and lo <= 0:
            raise FFError("disc_log_positive", name=k)
        out[k] = (lo, hi, scale, typ)
    return out


def _to_unit(v: float, lo: float, hi: float, scale: str) -> float:
    if scale == "log":
        return (math.log(v) - math.log(lo)) / (math.log(hi) - math.log(lo))
    return (v - lo) / (hi - lo)


def _from_unit(u: float, lo: float, hi: float, scale: str, typ: str) -> float:
    u = min(1.0, max(0.0, u))
    v = math.exp(math.log(lo) + u * (math.log(hi) - math.log(lo))) if scale == "log" else lo + u * (hi - lo)
    return float(round(v)) if typ == "int" else float(v)


def thumbnail(f: Any, cp: ColorParams) -> str:
    img = Image.fromarray(colorize(f, cp), "RGB")
    out = io.BytesIO()
    img.save(out, format="PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


def run_search(  # noqa: PLR0917 - public positional signature used by the API layer
    base: dict[str, Any],
    space: dict[str, list[Any]] | None = None,
    strategy: str = "evolution",
    budget: int = 200,
    seed: int = 42,
    weights: dict[str, float] | None = None,
    size: int = 128,
    keep: int = 24,
    color: dict[str, Any] | None = None,
    token: CancelToken = NEVER,
) -> dict[str, Any]:
    if strategy not in STRATEGIES:
        raise FFError("disc_strategy")
    if not (4 <= budget <= 3000):
        raise FFError("disc_budget")
    if not (48 <= size <= 320):
        raise FFError("disc_size")
    fam = base.get("fractal", "julia")
    space_v = _validate_space(space or DEFAULT_SPACES.get(fam, {}))
    names = list(space_v)
    rng = np.random.default_rng(int(seed))
    cp = ColorParams.from_dict(color or {})
    w, h = size, max(32, int(size * 3 / 4))
    t0 = time.perf_counter()

    evaluated: list[dict[str, Any]] = []
    history: list[float] = []
    best = -1.0

    def eval_unit(u: np.ndarray) -> dict[str, Any]:
        params = dict(base)
        for k, x in zip(names, u, strict=True):
            lo, hi, sc, ty = space_v[k]
            params[k] = _from_unit(float(x), lo, hi, sc, ty)
            if ty == "int":
                params[k] = int(params[k])
        p = FractalParams.from_dict(params)
        try:
            f = compute_field(p, w, h, token.child())
            m = evaluate(f, weights)
        except ValueError as exc:
            return {"params": params, "metrics": {"score": 0.0, "error": str(exc)}, "unit": u.tolist(), "ok": False}
        return {"params": params, "metrics": m, "unit": u.tolist(), "ok": True}

    n_init = budget if strategy == "random" else max(4, int(budget * 0.3))
    for i in range(budget):
        token.check()
        if i < n_init:
            u = rng.random(len(names))
        else:
            elite = sorted(evaluated, key=lambda r: -r["metrics"]["score"])[: max(3, len(evaluated) // 10)]
            parent = elite[int(rng.integers(len(elite)))]
            progress = (i - n_init) / max(1, budget - n_init)
            sigma = 0.15 * (1 - progress) + 0.01
            u = np.clip(np.asarray(parent["unit"]) + rng.normal(0, sigma, len(names)), 0, 1)
        r = eval_unit(u)
        r["index"] = i
        evaluated.append(r)
        best = max(best, r["metrics"]["score"])
        history.append(best)
        token.progress((i + 1) / budget)

    ranked = sorted(evaluated, key=lambda r: (-r["metrics"]["score"], r["index"]))
    # keep diverse candidates: skip near-duplicates in unit space
    chosen: list[dict[str, Any]] = []
    for r in ranked:
        if not r["ok"]:
            continue
        if any(np.linalg.norm(np.subtract(r["unit"], c["unit"])) < 0.03 for c in chosen):
            continue
        chosen.append(r)
        if len(chosen) >= keep:
            break
    candidates = []
    for rank, r in enumerate(chosen, 1):
        m = dict(r["metrics"])
        candidates.append(
            {
                "rank": rank,
                "index": r["index"],
                "params": r["params"],
                "metrics": m,
                "thumbnail": thumbnail(compute_field(FractalParams.from_dict(r["params"]), w, h, token.child()), cp),
            }
        )
    return {
        "candidates": candidates,
        "history": history,
        "evaluations": len(evaluated),
        "best_score": best,
        "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
        "config": {
            "base": base,
            "space": {k: list(v) for k, v in space_v.items()},
            "strategy": strategy,
            "budget": budget,
            "seed": int(seed),
            "weights": {**DEFAULT_WEIGHTS, **(weights or {})},
            "size": [w, h],
            "engine": ENGINE_VERSION,
            "algorithm": metrics_info(),
        },
        "disclaimer": render("disc_disclaimer", "ru"),
        "disclaimer_i18n": {
            "code": "disc_disclaimer",
            "params": {},
            "text": {"ru": render("disc_disclaimer", "ru"), "en": render("disc_disclaimer", "en")},
        },
    }
