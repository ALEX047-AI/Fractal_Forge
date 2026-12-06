"""Formula Discovery: which model of the library explains a target best?

For every family (template) of :mod:`families` the inverse search is run with the
same budget and seed; the families are then ranked by

    score = loss + λ · complexity        (λ = ``complexity_weight``)

i.e. a simple Occam penalty: a richer template must explain the target clearly
better to outrank a simpler one.  All families whose score lies within
``tolerance`` of the best are reported as *equivalent alternatives* — the
target does not allow to choose between them.

This is a bounded enumeration over a fixed library of templates, **not**
open-ended symbolic regression: formulas outside the library are never found.
"""

from __future__ import annotations

import time
from typing import Any

import numpy as np

from ..core.cancel import NEVER, CancelToken
from ..errors import FFError
from . import families
from .notes import note
from .search import ALGORITHM_NAME, ALGORITHM_VERSION, run_inverse

FAST_FAMILIES = ["julia", "multijulia3", "multijulia4", "multijulia_p", "phoenix", "multibrot"]


def run_discovery(  # noqa: PLR0917 - public positional signature used by the API layer
    target: np.ndarray,
    view: dict[str, float],
    base: dict[str, Any],
    fams: list[str] | None = None,
    budget_per_family: int = 800,
    seed: int = 42,
    resolution: int = 64,
    complexity_weight: float = 0.01,
    tolerance: float = 0.01,
    align: str = "none",
    token: CancelToken = NEVER,
    use_fast: bool = True,
) -> dict[str, Any]:
    fams = list(fams or FAST_FAMILIES)
    for f in fams:
        families.get(f)
    if not (0 <= complexity_weight <= 1 and 0 <= tolerance <= 1):
        raise FFError("inv_ranking")
    if token is NEVER:
        token = CancelToken()
    t0 = time.perf_counter()
    rows = []
    for i, fid in enumerate(fams):
        token.check()
        sub = token.child()
        r = run_inverse(
            target,
            view,
            base,
            [fid],
            "multilevel",
            budget_per_family,
            seed,
            resolution,
            weights={"complexity": 0.0},
            align=align,
            top_k=3,
            baseline=False,
            token=sub,
            use_fast=use_fast,
        )
        best = r["candidates"][0]
        k = families.get(fid)["complexity"]
        rows.append(
            {
                "family": fid,
                "name": families.get(fid)["name"],
                "template": families.get(fid)["formula"],
                "complexity": k,
                "loss": best["loss"],
                "score": best["loss"] + complexity_weight * k,
                "formula": best["formula"],
                "free": best["free"],
                "params": best["params"],
                "metrics": best["metrics"],
                "mask": best["mask"],
                "diff": best["diff"],
                "evaluations": r["evaluations"],
                "elapsed_s": r["elapsed_s"],
                "alternatives_within_family": [
                    c["formula"] for c in r["candidates"][1:] if c["loss"] <= best["loss"] * 1.15 + 0.002
                ],
            }
        )
        token.progress((i + 1) / len(fams))
    rows.sort(key=lambda r: r["score"])
    best = rows[0]
    for i, r in enumerate(rows):
        r["rank"] = i + 1
        r["equivalent"] = r["score"] <= best["score"] + tolerance
    eq = [r for r in rows if r["equivalent"]]
    notes = []
    if len(eq) > 1:
        notes.append(note("note_templates_equivalent", formulas="; ".join(r["formula"] for r in eq)))
    if best["metrics"]["iou"] < 0.9:
        notes.append(note("note_no_template", iou=best["metrics"]["iou"]))
    notes.append(note("note_descriptive"))
    return {
        "ranking": rows,
        "best": best["family"],
        "equivalent": [r["family"] for r in eq],
        "notes": [n["text"]["ru"] for n in notes],
        "notes_i18n": notes,
        "algorithm": {
            "name": "formula-discovery",
            "version": ALGORITHM_VERSION,
            "search": {"name": ALGORITHM_NAME, "version": ALGORITHM_VERSION},
        },
        "complexity_weight": complexity_weight,
        "tolerance": tolerance,
        "seed": seed,
        "budget_per_family": budget_per_family,
        "resolution": resolution,
        "elapsed_s": time.perf_counter() - t0,
    }
