"""Formula Discovery study: can the library tell which template produced a target?

    python scripts/run_discovery_study.py --out docs/data/formula_discovery_study.json
    python scripts/run_discovery_study.py --phoenix docs/data/phoenix_study.json

Targets are generated from known templates; the discovery ranking is then run
over the six fast families with the same budget and seed.  Success criterion
(fixed beforehand): the generating family is ranked first *or* is reported as
an equivalent alternative.

``--phoenix`` runs the separate recovery study of target D4 (Phoenix,
c = 0.5667, p = −0.5) in the ``phoenix`` family alone: the discovery budget
(800) and 2×, 4×, 8× of it; five independent starts (seeds 42…46, 800 each);
the oracle box (±0.05 around the truth, started 0.03 away from it — not
available to a user, it only separates "global search" from "local
refinement" difficulty); each with and without the escape-time hinge in the
fine polishing.  It also records the mask IoU at random distances from the
truth (how narrow the basin of the exact parameters is).
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend import ENGINE_VERSION
from backend.inverse import search
from backend.inverse.discovery import FAST_FAMILIES, run_discovery
from backend.inverse.masks import mask_from_params

VIEW = {"center_x": 0.0, "center_y": 0.0, "span": 3.2, "rotation": 0.0}
BASE = {"max_iter": 200, "escape_radius": 4.0}
TARGETS = [
    ("D1", "julia", {"fractal": "julia", "c_re": -0.123, "c_im": 0.745}),
    ("D2", "multijulia3", {"fractal": "multijulia", "power": 3, "c_re": 0.4, "c_im": 0.3}),
    ("D3", "multijulia4", {"fractal": "multijulia", "power": 4, "c_re": -0.6, "c_im": 0.2}),
    ("D4", "phoenix", {"fractal": "phoenix", "c_re": 0.5667, "c_im": 0.0, "phoenix_re": -0.5, "phoenix_im": 0.0}),
    ("D5", "multibrot", {"fractal": "multibrot", "power": 5}),
    ("D6", None, "square"),
]


PHOENIX_TRUTH = {"c_re": 0.5667, "c_im": 0.0, "phoenix_re": -0.5, "phoenix_im": 0.0}


def _phoenix_run(target: np.ndarray, budget: int, seed: int, start=None, radius=None) -> dict:
    t0 = time.perf_counter()
    r = search.run_inverse(
        target,
        VIEW,
        BASE,
        ["phoenix"],
        "multilevel",
        budget,
        seed,
        64,
        weights={"complexity": 0.0},
        start=start,
        local_radius=radius,
        top_k=3,
        baseline=False,
    )
    b = r["candidates"][0]
    err = float(np.sqrt(sum((b["free"][k] - v) ** 2 for k, v in PHOENIX_TRUTH.items())))
    return {
        "budget": budget,
        "seed": seed,
        "iou": b["metrics"]["iou"],
        "loss": b["loss"],
        "param_error": err,
        "free": b["free"],
        "elapsed_s": round(time.perf_counter() - t0, 1),
    }


def phoenix_study(out: str) -> None:
    """Budget / multi-start / oracle-box study of the Phoenix target, with and without the hinge."""
    target = mask_from_params({"fractal": "phoenix", **PHOENIX_TRUTH, **VIEW, **BASE}, 128, 128)
    rng = np.random.default_rng(0)
    landscape = []
    for d in (1e-4, 1e-3, 1e-2, 3e-2):
        ious = []
        for _ in range(12):
            v = rng.normal(size=4)
            v *= d / np.linalg.norm(v)
            p = {k: x + dv for (k, x), dv in zip(PHOENIX_TRUTH.items(), v, strict=True)}
            m = mask_from_params({"fractal": "phoenix", **p, **VIEW, **BASE}, 128, 128)
            ious.append(float(np.count_nonzero(m & target) / max(1, np.count_nonzero(m | target))))
        landscape.append({"distance": d, "iou_min": min(ious), "iou_mean": float(np.mean(ious)), "iou_max": max(ious)})
        print("landscape", landscape[-1], flush=True)
    gate = search.HINGE_GATE_IOU
    res: dict = {
        "truth": PHOENIX_TRUTH,
        "resolution": 64,
        "target_resolution": 128,
        "engine": ENGINE_VERSION,
        "algorithm": {"name": search.ALGORITHM_NAME, "version": search.ALGORITHM_VERSION},
        "param_error": "Euclidean distance to the truth in (c_re, c_im, p_re, p_im)",
        "target_coverage": float(target.mean()),
        "landscape": landscape,
        "variants": {},
    }
    try:
        for label, g in (("hinge", gate), ("no_hinge", 0.0)):
            search.HINGE_GATE_IOU = g
            rows: dict = {"budget": [], "multistart": []}
            for budget in (800, 1600, 3200, 6400):
                rows["budget"].append(_phoenix_run(target, budget, 42))
                print(label, rows["budget"][-1], flush=True)
            for seed in range(42, 47):
                rows["multistart"].append(_phoenix_run(target, 800, seed))
                print(label, rows["multistart"][-1], flush=True)
            rows["multistart_best"] = min(rows["multistart"], key=lambda x: x["loss"])
            # box ±0.05 around the truth; the start itself is 0.03 away so it is not the answer
            start = {k: v + d for (k, v), d in zip(PHOENIX_TRUTH.items(), (0.015, -0.015, 0.015, 0.015), strict=True)}
            box = {k: (start[k] - 0.05, start[k] + 0.05) for k in start}
            assert all(lo < PHOENIX_TRUTH[k] < hi for k, (lo, hi) in box.items())
            rows["oracle_box"] = _phoenix_run(target, 800, 42, start=start, radius=0.05)
            print(label, "oracle", rows["oracle_box"], flush=True)
            res["variants"][label] = rows
    finally:
        search.HINGE_GATE_IOU = gate
    Path(out).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/data/formula_discovery_study.json")
    ap.add_argument("--phoenix", default=None, help="run the Phoenix (D4) recovery study into this JSON file")
    a = ap.parse_args()
    if a.phoenix:
        phoenix_study(a.phoenix)
        return
    rows = []
    for did, truth, spec in TARGETS:
        if spec == "square":
            t = np.zeros((128, 128), bool)
            t[32:96, 32:96] = True
        else:
            t = mask_from_params({**spec, **VIEW, **BASE}, 128, 128)
        t0 = time.perf_counter()
        r = run_discovery(t, VIEW, BASE, FAST_FAMILIES, 800, 42, 64)
        ok = (truth is None and r["ranking"][0]["metrics"]["iou"] < 0.9) or (
            truth is not None and (r["best"] == truth or truth in r["equivalent"])
        )
        rows.append(
            {
                "id": did,
                "truth": truth,
                "best": r["best"],
                "equivalent": r["equivalent"],
                "success": ok,
                "elapsed_s": round(time.perf_counter() - t0, 1),
                "notes": r["notes"],
                "ranking": [
                    {k: x[k] for k in ("rank", "family", "formula", "complexity", "loss", "score")}
                    | {"iou": x["metrics"]["iou"]}
                    for x in r["ranking"]
                ],
            }
        )
        print(did, truth, "->", r["best"], r["equivalent"], "OK" if ok else "FAIL")
    Path(a.out).write_text(
        json.dumps(
            {
                "criterion": "the true template is ranked first or among the equivalent ones; for an "
                "unreachable target the best IoU is below 0.9",
                "engine": ENGINE_VERSION,
                "algorithm": {"name": search.ALGORITHM_NAME, "version": search.ALGORITHM_VERSION},
                "budget_per_family": 800,
                "resolution": 64,
                "seed": 42,
                "families": FAST_FAMILIES,
                "targets": rows,
            },
            ensure_ascii=False,
            indent=1,
        ),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
