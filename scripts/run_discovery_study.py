"""Formula Discovery study: can the library tell which template produced a target?

    python scripts/run_discovery_study.py --out docs/data/formula_discovery_study.json

Targets are generated from known templates; the discovery ranking is then run
over the six fast families with the same budget and seed.  Success criterion
(fixed beforehand): the generating family is ranked first *or* is reported as
an equivalent alternative.
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.inverse.discovery import FAST_FAMILIES, run_discovery  # noqa: E402
from backend.inverse.masks import mask_from_params  # noqa: E402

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


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/data/formula_discovery_study.json")
    a = ap.parse_args()
    rows = []
    for did, truth, spec in TARGETS:
        if spec == "square":
            t = np.zeros((128, 128), bool)
            t[32:96, 32:96] = True
        else:
            t = mask_from_params({**spec, **VIEW, **BASE}, 128, 128)
        t0 = time.perf_counter()
        r = run_discovery(t, VIEW, BASE, FAST_FAMILIES, 800, 42, 64)
        ok = (truth is None and r["ranking"][0]["metrics"]["iou"] < 0.9) or \
             (truth is not None and (r["best"] == truth or truth in r["equivalent"]))
        rows.append({"id": did, "truth": truth, "best": r["best"], "equivalent": r["equivalent"], "success": ok,
                     "elapsed_s": round(time.perf_counter() - t0, 1), "notes": r["notes"],
                     "ranking": [{k: x[k] for k in ("rank", "family", "formula", "complexity", "loss", "score")}
                                 | {"iou": x["metrics"]["iou"]} for x in r["ranking"]]})
        print(did, truth, "->", r["best"], r["equivalent"], "OK" if ok else "FAIL")
    Path(a.out).write_text(json.dumps({"criterion": "истинный шаблон на 1-м месте или среди равноценных; для "
                                       "недостижимой цели — лучший IoU < 0.9", "budget_per_family": 800,
                                       "resolution": 64, "seed": 42, "families": FAST_FAMILIES, "targets": rows},
                                      ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
