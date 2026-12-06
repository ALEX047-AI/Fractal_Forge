"""Search algorithms for the inverse problem and the result assembly.

Methods (all deterministic for a given seed):

* ``multilevel`` — scrambled Sobol sampling of the parameter box at a coarse
  resolution (40 % of the budget), selection of distinct promising basins,
  then Nelder–Mead refinement of every basin at the search resolution;
* ``differential_evolution`` — SciPy's DE (rand/1/bin, Sobol initialisation)
  at the search resolution;
* ``random`` — uniform random sampling at the search resolution. It is also
  run as the **baseline** with the same budget so every report states whether
  the chosen method actually beats a naive search.
"""

from __future__ import annotations

import contextlib
import math
import time
from typing import Any

import numpy as np
from scipy import optimize
from scipy.stats import qmc

from .. import ENGINE_VERSION
from ..core import jit
from ..core.cancel import NEVER, CancelToken
from ..errors import FFError
from . import families
from .masks import diff_image, encode_mask, encode_rgb, resize_mask
from .metrics import all_metrics
from .notes import join, note
from .objective import BudgetExhausted, Problem

METHODS = ("multilevel", "differential_evolution", "random")
REACHABLE_IOU = 0.90
#: below this mask IoU at the fine resolution the polishing also uses the escape-time hinge
HINGE_GATE_IOU = 0.90
#: version of the search procedure (bumped when the result for a fixed seed can change);
#: 1.1 — escape-time hinge in the fine polishing when the mask IoU there is < HINGE_GATE_IOU
ALGORITHM_NAME = "inverse-search"
ALGORITHM_VERSION = "1.1"


class Box:
    """Mapping between the unit cube and a family's parameter box."""

    def __init__(self, fid: str, start: dict[str, float] | None = None, radius: float | None = None) -> None:
        self.fid = fid
        self.names: list[str] = []
        lo, hi = [], []
        for name, a0, b0 in families.get(fid)["params"]:
            a, b = a0, b0
            if start is not None and radius is not None and name in start:
                s = float(start[name])
                a, b = max(a0, s - radius), min(b0, s + radius)
                if a >= b:  # start outside the family box: centre a small window on it
                    a, b = s - radius, s + radius
            self.names.append(name)
            lo.append(a)
            hi.append(b)
        self.lo = np.array(lo)
        self.hi = np.array(hi)
        self.dim = len(self.names)

    def values(self, u: np.ndarray) -> dict[str, float]:
        x = self.lo + np.clip(u, 0.0, 1.0) * (self.hi - self.lo)
        return {n: float(v) for n, v in zip(self.names, x, strict=True)}

    def unit(self, vals: tuple[float, ...]) -> np.ndarray:
        return (np.asarray(vals) - self.lo) / (self.hi - self.lo)


def _distinct(points: list[tuple[np.ndarray, float]], k: int, min_dist: float) -> list[tuple[np.ndarray, float]]:
    out: list[tuple[np.ndarray, float]] = []
    for u, loss in sorted(points, key=lambda t: t[1]):
        if all(np.linalg.norm(u - v) > min_dist for v, _ in out):
            out.append((u, loss))
            if len(out) >= k:
                break
    return out


def _run_random(prob: Problem, box: Box, n: int, res: int, rng: np.random.Generator) -> None:
    for _ in range(n):
        prob.evaluate(box.fid, box.values(rng.random(box.dim)), res)


def _run_de(prob: Problem, box: Box, n: int, res: int, seed: int) -> None:
    popsize = 10 if box.dim <= 2 else 8
    pop = popsize * box.dim
    maxiter = max(1, n // pop - 1)
    used0 = prob.evaluations
    limit = used0 + n

    def f(u: np.ndarray) -> float:
        if prob.evaluations >= limit:
            raise BudgetExhausted
        return prob.evaluate(box.fid, box.values(u), res)

    with contextlib.suppress(BudgetExhausted):
        optimize.differential_evolution(
            f,
            [(0.0, 1.0)] * box.dim,
            seed=seed,
            popsize=popsize,
            maxiter=maxiter,
            tol=0,
            atol=0,
            polish=False,
            init="sobol",
            updating="immediate",
            mutation=(0.5, 1.0),
            recombination=0.7,
        )


def _nelder_mead(  # noqa: PLR0917 - private helper
    prob: Problem, box: Box, u0: np.ndarray, step: float, n: int, res: int, known: float | None = None
) -> None:
    """Nelder–Mead on the regular loss with at most ``n`` new evaluations.

    ``known`` is the already counted loss of ``u0`` at ``res``; the first
    (identical) evaluation of the simplex then reuses it instead of paying twice.
    """
    limit = prob.evaluations + n
    pending = [known]

    def f(u: np.ndarray) -> float:
        if pending[0] is not None and np.array_equal(u, u0):
            value, pending[0] = pending[0], None
            return value
        if prob.evaluations >= limit:
            raise BudgetExhausted
        return prob.evaluate(box.fid, box.values(u), res)

    simplex = np.vstack([u0] + [np.clip(u0 + step * np.eye(box.dim)[i], 0, 1) for i in range(box.dim)])
    with contextlib.suppress(BudgetExhausted):
        optimize.minimize(
            f,
            u0,
            method="Nelder-Mead",
            options={
                "initial_simplex": simplex,
                "xatol": 1e-7,
                "fatol": 1e-8,
                "maxfev": n + (known is not None),
                "adaptive": box.dim > 2,
            },
        )


def _hinge_nelder_mead(  # noqa: PLR0917 - private helper
    prob: Problem, box: Box, u0: np.ndarray, step: float, n: int, res: int
) -> int:
    """Nelder–Mead on the escape-time hinge (see objective.py); returns the evaluations used.

    The hinge is continuous in the parameters and vanishes only where the
    candidate mask equals the target, so it has a wide basin even where the
    mask IoU is a needle (thin sets near the boundary of M).  The tolerances are
    far below the search grid because there IoU ≥ 0.98 needs |Δc| ≈ 10⁻⁸.
    Families without an escape-time field use no budget here.
    """
    start = prob.evaluations
    limit = start + n
    if n < 10 or not prob.supports_hinge(box.fid):
        return 0

    def f(u: np.ndarray) -> float:
        if prob.evaluations >= limit:
            raise BudgetExhausted
        out = prob.evaluate_hinge(box.fid, box.values(u), res)
        assert out is not None
        return out[0]

    simplex = np.vstack([u0] + [np.clip(u0 + step * np.eye(box.dim)[i], 0, 1) for i in range(box.dim)])
    with contextlib.suppress(BudgetExhausted):
        optimize.minimize(
            f,
            u0,
            method="Nelder-Mead",
            options={"initial_simplex": simplex, "xatol": 1e-11, "fatol": 1e-12, "maxfev": n, "adaptive": box.dim > 2},
        )
    return prob.evaluations - start


def _run_multilevel(  # noqa: PLR0917 - private helper
    prob: Problem, box: Box, n: int, res: int, seed: int, start_u: np.ndarray | None, fine: int
) -> None:
    """Coarse Sobol scan (35 %) → Nelder–Mead per basin (40 %) → polishing at the fine resolution (25 %).

    Polishing starts by evaluating the best point of the most promising basin
    at the fine resolution.  If its mask already matches the target
    (IoU ≥ ``HINGE_GATE_IOU``) the regular loss has a usable basin and every
    basin gets its whole share on it, exactly as without the hinge.
    Otherwise — typically a thin set near the boundary of M, where the loss
    is a needle around the exact parameters — half of the share
    goes to Nelder–Mead on the escape-time hinge (objective.py) and the rest to
    the regular loss, started from the best point the hinge run reached.  All
    evaluations are recorded with the regular loss, so candidates are ranked
    by the same objective in both cases.
    """
    coarse = max(32, res // 2)
    used0 = prob.evaluations
    n1 = max(8, int(n * 0.35))
    m = int(2 ** math.ceil(math.log2(n1)))
    pts = qmc.Sobol(box.dim, scramble=True, seed=seed).random(m)[:n1]
    if start_u is not None:
        pts = np.vstack([start_u[None, :], pts[:-1]])
    scored = [(u, prob.evaluate(box.fid, box.values(u), coarse)) for u in pts]
    cell = n1 ** (-1.0 / box.dim)
    n2 = int(n * 0.40) if fine > res else n - (prob.evaluations - used0)
    seeds = _distinct(scored, int(min(6, max(2, n2 // 40))), 1.5 * cell)
    h0 = len(prob.history)
    stage2_end = prob.evaluations + n2
    for u0, _ in seeds:
        per = max(10, n2 // len(seeds))
        _nelder_mead(prob, box, u0, 0.5 * cell, min(per, stage2_end - prob.evaluations), res)
        if prob.evaluations >= stage2_end:
            break
    if fine <= res:
        return
    mids = [(box.unit(v), loss) for fid, v, loss, r in prob.history[h0:] if r == res]
    best = _distinct(mids, 2, 0.02)
    n3 = n - (prob.evaluations - used0)
    step = 0.25 * cell / 4
    use_hinge: bool | None = None
    for u0, _ in best:
        per = max(10, n3 // len(best))
        h1 = len(prob.history)
        loss0, iou0 = prob.evaluate_with_iou(box.fid, box.values(u0), fine)
        if use_hinge is None:  # decided once, by the most promising basin
            use_hinge = iou0 < HINGE_GATE_IOU and prob.supports_hinge(box.fid)
        if not use_hinge:
            _nelder_mead(prob, box, u0, step, per - 1, fine, known=loss0)
            continue
        used = 1 + _hinge_nelder_mead(prob, box, u0, step, per // 2 - 1, fine)
        # continue on the regular loss from the best point reached so far in this basin
        u1, _ = min(((box.unit(v), loss) for _, v, loss, _ in prob.history[h1:]), key=lambda t: t[1])
        _nelder_mead(prob, box, u1, step, max(10, per - used), fine)


def _search_family(  # noqa: PLR0917 - private helper
    prob: Problem,
    fid: str,
    method: str,
    n: int,
    res: int,
    seed: int,
    start: dict[str, float] | None,
    radius: float | None,
    fine: int = 0,
) -> Box:
    box = Box(fid, start, radius)
    start_u = None
    if start is not None and all(k in start for k in box.names):
        start_u = np.clip(box.unit(tuple(float(start[k]) for k in box.names)), 0, 1)
    try:
        if method == "random":
            _run_random(prob, box, n, res, np.random.default_rng(seed))
        elif method == "differential_evolution":
            _run_de(prob, box, n, res, seed)
        else:
            _run_multilevel(prob, box, n, res, seed, start_u, fine)
    except BudgetExhausted:
        pass
    return box


def _top_candidates(
    prob: Problem, boxes: dict[str, Box], res: int, k: int
) -> list[tuple[str, dict[str, float], float]]:
    """Distinct best points of the history (evaluations at the search resolution or finer; finest first)."""
    out: list[tuple[str, dict[str, float], float]] = []
    seen: dict[str, list[np.ndarray]] = {}
    for fid, vals, loss, r in sorted(prob.history, key=lambda h: (-h[3], h[2])):
        if r < res:
            continue
        u = boxes[fid].unit(vals)
        if any(np.linalg.norm(u - v) < 0.01 for v in seen.get(fid, [])):
            continue
        seen.setdefault(fid, []).append(u)
        out.append((fid, dict(zip(boxes[fid].names, vals, strict=True)), loss))
        if len(out) >= k:
            break
    return out


def _final(  # noqa: PLR0917 - private helper
    prob: Problem, fid: str, values: dict[str, float], out_res: int, target: np.ndarray, roi, protected
) -> dict[str, Any]:
    inside, soft, view = prob.render(fid, values, out_res)
    loss = prob.loss_of(fid, inside, soft, out_res)
    params = families.build_params(fid, prob.base, values)
    params.update(view)
    return {
        "family": fid,
        "params": params,
        "free": {k: round(v, 10) for k, v in values.items()},
        "formula": families.formula_text(fid, values),
        "loss": loss,
        "complexity": families.get(fid)["complexity"],
        "view": view,
        "metrics": all_metrics(target, inside, roi, protected),
        "mask": encode_mask(inside),
        "diff": encode_rgb(diff_image(target, inside, roi, protected)),
        "_inside": inside,
    }


def run_inverse(  # noqa: PLR0917 - public positional signature used by the API, benchmark and tests
    target: np.ndarray,
    view: dict[str, float],
    base: dict[str, Any],
    fams: list[str],
    method: str = "multilevel",
    budget: int = 1500,
    seed: int = 42,
    resolution: int = 96,
    weights: dict[str, float] | None = None,
    align: str = "none",
    roi: np.ndarray | None = None,
    protected: np.ndarray | None = None,
    start: dict[str, float] | None = None,
    local_radius: float | None = None,
    top_k: int = 6,
    baseline: bool = True,
    token: CancelToken = NEVER,
    use_fast: bool = True,
) -> dict[str, Any]:
    """Search parameters whose fractal reproduces ``target`` (bool mask in ``view``)."""
    if method not in METHODS:
        raise FFError("inv_method", methods=", ".join(METHODS))
    if not fams:
        raise FFError("inv_no_family")
    for fid in fams:
        families.get(fid)
    if target.shape[0] != target.shape[1]:
        raise FFError("inv_target_not_square")
    if not (32 <= resolution <= 256):
        raise FFError("inv_resolution")
    if not (10 <= budget <= 20000):
        raise FFError("inv_budget")
    if not (1 <= top_k <= 20):
        raise FFError("inv_top_k")
    if local_radius is not None and not (0 < local_radius <= 2):
        raise FFError("inv_local_radius")
    if token is NEVER:
        token = CancelToken()
    t0 = time.perf_counter()
    out_res = min(target.shape[0], 256)
    tgt = resize_mask(target, out_res, out_res)
    roi_o = resize_mask(roi, out_res, out_res) if roi is not None else None
    prot_o = resize_mask(protected, out_res, out_res) if protected is not None else None

    base_budget = budget
    total = budget * (2 if baseline and method != "random" else 1)
    prob = Problem(target, view, dict(base), roi, protected, dict(weights or {}), align, total, token, use_fast)
    per_family = max(10, budget // len(fams))
    boxes: dict[str, Box] = {}
    trace: list[dict[str, float]] = []
    best = math.inf
    for i, fid in enumerate(fams):
        n = per_family if i < len(fams) - 1 else base_budget - (prob.evaluations)
        h0 = len(prob.history)
        boxes[fid] = _search_family(
            prob, fid, method, max(n, 10), resolution, seed + i, start, local_radius, fine=out_res
        )
        for j, (_, _, loss, _) in enumerate(prob.history[h0:], start=h0 + 1):
            best = min(best, loss)
            if j % 25 == 0 or j == len(prob.history):
                trace.append({"evals": j, "best_loss": best})
    main_hist = list(prob.history)
    main_evals = prob.evaluations
    elapsed_main = time.perf_counter() - t0

    base_info = None
    if baseline and method != "random":
        prob.history = []
        b0 = time.perf_counter()
        bboxes: dict[str, Box] = {}
        for i, fid in enumerate(fams):
            bboxes[fid] = _search_family(
                prob,
                fid,
                "random",
                per_family if i < len(fams) - 1 else base_budget - (prob.evaluations - main_evals),
                resolution,
                seed + i,
                start,
                local_radius,
            )
        bt = _top_candidates(prob, bboxes, resolution, 1)
        if bt:
            fb = _final(prob, bt[0][0], bt[0][1], out_res, tgt, roi_o, prot_o)
            fb.pop("_inside")
            base_info = {
                "method": "random",
                "best_loss": fb["loss"],
                "best_metrics": fb["metrics"],
                "best_family": fb["family"],
                "best_free": fb["free"],
                "best_formula": fb["formula"],
                "evaluations": prob.evaluations - main_evals,
                "elapsed_s": time.perf_counter() - b0,
            }
        prob.history = main_hist

    tops = _top_candidates(prob, boxes, resolution, top_k)
    cands = [_final(prob, fid, vals, out_res, tgt, roi_o, prot_o) for fid, vals, _ in tops]
    cands.sort(key=lambda c: c["loss"])
    notes: list[dict[str, Any]] = []
    ambiguity: list[dict[str, Any]] = []
    # mirror ambiguity: K(conj c) = conj K(c) — test the mirrored parameter explicitly
    if cands and "c_im" in cands[0]["free"] and abs(cands[0]["free"]["c_im"]) > 1e-6 and align == "none":
        c0 = cands[0]
        mv = dict(c0["free"])
        mv["c_im"] = -mv["c_im"]
        if "phoenix_im" in mv:
            mv["phoenix_im"] = -mv["phoenix_im"]
        if "a_im" in mv:
            mv["a_im"] = -mv["a_im"]
        mirror = _final(prob, c0["family"], mv, out_res, tgt, roi_o, prot_o)
        if mirror["loss"] <= c0["loss"] * 1.15 + 0.002 and not any(
            c["family"] == mirror["family"] and all(abs(c["free"][k] - mirror["free"][k]) < 1e-3 for k in mv)
            for c in cands
        ):
            cands.append(mirror)
            cands.sort(key=lambda c: c["loss"])
    for i, c in enumerate(cands):
        c["rank"] = i + 1
    if cands:
        b = cands[0]
        thr = b["loss"] * 1.15 + 0.002
        for c in cands:
            c["ambiguous_with"] = [
                d["rank"]
                for d in cands
                if d is not c
                and d["loss"] <= thr
                and c["loss"] <= thr
                and np.count_nonzero(d["_inside"] ^ c["_inside"]) / d["_inside"].size < 0.02
            ]

        def far(c: dict[str, Any]) -> bool:
            """Genuinely different parameters (not the same basin found twice)."""
            if c["family"] != b["family"]:
                return True
            box = boxes.get(c["family"]) or Box(c["family"])
            ub = box.unit(tuple(b["free"][n] for n in box.names))
            uc = box.unit(tuple(c["free"][n] for n in box.names))
            return float(np.linalg.norm(ub - uc)) > 0.05

        similar = [c for c in cands[1:] if c["loss"] <= thr and far(c)]
        if similar:
            ambiguity.append(note("note_ambiguous", ranks=", ".join(str(c["rank"]) for c in [b, *similar])))
            if abs(b["free"].get("c_im", 0.0)) > 0.01 and any(
                c["family"] == b["family"]
                and "c_im" in c["free"]
                and abs(c["free"]["c_im"] + b["free"]["c_im"]) < 0.02 * max(1.0, abs(b["free"]["c_im"]))
                and abs(c["free"]["c_re"] - b["free"]["c_re"]) < 0.02
                for c in similar
            ):
                ambiguity.append(note("note_mirror_pair"))
    for c in cands:
        c.pop("_inside", None)
    reachable = bool(cands) and cands[0]["metrics"]["iou"] >= REACHABLE_IOU
    if cands and not reachable:
        notes.append(note("note_unreachable", iou=cands[0]["metrics"]["iou"], limit=REACHABLE_IOU))
    if roi is not None and roi.any() and cands:
        m = cands[0]["metrics"]
        if m["roi_error"] is not None and m["roi_error"] > 0.1:
            notes.append(note("note_roi_not_reproduced", error=m["roi_error"]))
        if m["protected_error"] is not None and m["protected_error"] > 0.05:
            notes.append(note("note_protected_changed", error=m["protected_error"]))
    if base_info and cands:
        better = cands[0]["loss"] < base_info["best_loss"] - 1e-9
        notes.append(
            note(
                "note_beats_baseline" if better else "note_not_beats_baseline",
                loss=cands[0]["loss"],
                baseline=base_info["best_loss"],
            )
        )
    token.progress(1.0)
    return {
        "candidates": cands,
        "baseline": base_info,
        "trace": trace,
        "evaluations": main_evals,
        "elapsed_s": elapsed_main,
        "seed": seed,
        "method": method,
        "resolution": resolution,
        "output_resolution": out_res,
        "families": fams,
        "align": align,
        "budget": budget,
        "engine": "numba" if (jit.AVAILABLE and use_fast) else "numpy",
        "engine_version": ENGINE_VERSION,
        "reachable": reachable,
        "notes": [n["text"]["ru"] for n in notes],
        "notes_i18n": notes,
        "ambiguity": join(ambiguity)["ru"] if ambiguity else None,
        "ambiguity_i18n": {"parts": ambiguity, "text": join(ambiguity)} if ambiguity else None,
        "algorithm": {"name": ALGORITHM_NAME, "version": ALGORITHM_VERSION, "method": method},
        "weights": prob.weights,
        "base": base,
    }
