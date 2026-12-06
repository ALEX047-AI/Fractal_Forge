"""Reference experiments for Julia parameter recovery (fixed before the final run).

Run:  python -m backend.inverse.benchmark --out docs/data/inverse_benchmark.json

Every experiment builds a target mask from *known* parameters (or a deliberately
unreachable / edited target), runs the inverse search with a fixed seed and
compares the result with the truth.  Success criteria are declared in
``CRITERIA`` and in docs/SCIENTIFIC_VALIDATION.md *before* the run; they are not
tuned on the results.  Every experiment also runs the baseline (random search
with the same budget).
"""

from __future__ import annotations

import argparse
import json
import platform
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np

from .. import ENGINE_VERSION
from ..core.cancel import NEVER, CancelToken
from .masks import mask_from_params
from .search import ALGORITHM_NAME, ALGORITHM_VERSION, run_inverse

VIEW = {"center_x": 0.0, "center_y": 0.0, "span": 3.2, "rotation": 0.0}
BASE = {"max_iter": 200, "escape_radius": 4.0}
RES_TARGET = 192
SEARCH = {"method": "multilevel", "budget": 1500, "seed": 42, "resolution": 96}

CRITERIA = {
    "exact": "|Δc| ≤ 0.005 и IoU ≥ 0.98 (IoU с исходной целевой маской)",
    "lowres": "|Δc| ≤ 0.01 и IoU ≥ 0.97",
    "aligned": "|Δc| ≤ 0.02 и IoU ≥ 0.90 (положение и масштаб цели неизвестны)",
    "noise": "|Δc| ≤ 0.01 и IoU с чистой (незашумлённой) маской ≥ 0.95",
    "edited": "защищённая область сохранена (ошибка ≤ 5 %) и при ошибке в изменённой области > 10 % выдано предупреждение",  # noqa: E501 - fixed criterion text
    "unreachable": "алгоритм сообщает о недостижимости (reachable = false, лучший IoU < 0.90)",
    "ambiguous": "|Δc| ≤ 0.03 и (сообщено о неоднозначности или IoU ≥ 0.98)",
    "family": "выбрано верное семейство и |Δc| ≤ 0.01",
}


def _julia(
    c: complex, res: int = RES_TARGET, view: dict[str, float] | None = None, fam: str = "julia", power: float = 2.0
) -> np.ndarray:
    p = {"fractal": fam, "c_re": c.real, "c_im": c.imag, "power": power, **(view or VIEW), **BASE}
    return mask_from_params(p, res, res)


def _disk(res: int, cx: float, cy: float, r: float) -> np.ndarray:
    y, x = np.mgrid[0:res, 0:res] + 0.5
    return (x - cx * res) ** 2 + (y - cy * res) ** 2 <= (r * res) ** 2


def experiments() -> list[dict[str, Any]]:
    rng = np.random.default_rng(7)
    ex: list[dict[str, Any]] = []

    def add(eid, title, kind, truth, target, **kw):
        ex.append({"id": eid, "title": title, "kind": kind, "truth": truth, "target": target, **kw})

    for eid, title, c in [
        ("E01", "Базилика c = −1", complex(-1.0, 0.0)),
        ("E02", "Кролик Дуади c = −0.123 + 0.745i", complex(-0.123, 0.745)),
        ("E03", "c = 0.3 + 0.5i", complex(0.3, 0.5)),
        ("E04", "Между узлами сетки c = −0.6123 + 0.4017i", complex(-0.6123, 0.4017)),
        ("E05", "Между узлами сетки c = 0.1127 + 0.5713i", complex(0.1127, 0.5713)),
        ("E06", "Тонкая структура у границы M c = −0.8 + 0.156i", complex(-0.8, 0.156)),
    ]:
        add(eid, title, "exact", c, _julia(c))
    zoom = {"center_x": 0.3, "center_y": -0.2, "span": 2.0, "rotation": 0.0}
    c = complex(-0.3817, 0.2433)
    add(
        "E07",
        "Другой масштаб и центр (известный вид) c = −0.3817 + 0.2433i",
        "exact",
        c,
        _julia(c, view=zoom),
        view=zoom,
    )
    c = complex(-1.1, 0.2)
    add("E08", "Цель 256 px, поиск на 64 px, c = −1.1 + 0.2i", "lowres", c, _julia(c, 256), resolution=64)
    c = complex(-0.2, 0.0)
    shifted = {"center_x": -0.35, "center_y": 0.25, "span": 4.6, "rotation": 0.0}
    add(
        "E09",
        "Неизвестные положение и масштаб (выравнивание), c = −0.2",
        "aligned",
        c,
        _julia(c, view=shifted),
        align="similarity",
        view_note=shifted,
    )
    c = complex(-0.123, 0.745)
    clean = _julia(c)
    noisy = clean ^ (rng.random(clean.shape) < 0.05)
    add("E10", "Шум 5 % (соль-перец), кролик", "noise", c, noisy, clean=clean)
    c = complex(-1.0, 0.0)
    edited = _julia(c).copy()
    roi = _disk(RES_TARGET, 0.70, 0.5, 0.12)
    edited[roi] = False
    protected = _disk(RES_TARGET, 0.30, 0.5, 0.15)
    add(
        "E11",
        "Локальное изменение: удалена часть базилики, левая часть защищена",
        "edited",
        c,
        edited,
        roi=roi,
        protected=protected,
    )
    sq = np.zeros((RES_TARGET, RES_TARGET), bool)
    sq[48:144, 48:144] = True
    add("E12", "Недостижимая цель: квадрат", "unreachable", None, sq)
    c = complex(-0.123, -0.745)
    add("E13", "Зеркальная цель: c = −0.123 − 0.745i (сопряжённый кролик)", "exact", c, _julia(c))
    c = complex(-0.6123, 0.4017)
    add("E14", "Очень низкое разрешение цели 32 px", "ambiguous", c, _julia(c, 32), resolution=32)
    c = complex(0.4, 0.3)
    add(
        "E15",
        "Выбор семейства: z³ + c среди {z² + c, z³ + c}, c = 0.4 + 0.3i",
        "family",
        c,
        _julia(c, fam="multijulia", power=3.0),
        families=["julia", "multijulia3"],
        truth_family="multijulia3",
    )
    return ex


def _judge(e: dict[str, Any], r: dict[str, Any]) -> tuple[bool, dict[str, Any]]:
    best = r["candidates"][0] if r["candidates"] else None
    info: dict[str, Any] = {}
    if best is None:
        return False, info
    m = best["metrics"]
    info["iou"] = m["iou"]
    if e["truth"] is not None and "c_re" in best["free"]:
        info["param_error"] = abs(complex(best["free"]["c_re"], best["free"]["c_im"]) - e["truth"])
    k = e["kind"]
    if k == "exact":
        return info["param_error"] <= 0.005 and m["iou"] >= 0.98, info
    if k == "lowres":
        return info["param_error"] <= 0.01 and m["iou"] >= 0.97, info
    if k == "aligned":
        return info["param_error"] <= 0.02 and m["iou"] >= 0.90, info
    if k == "noise":
        cand = mask_from_params({**best["params"]}, RES_TARGET, RES_TARGET)
        info["iou_clean"] = float(np.count_nonzero(cand & e["clean"]) / max(1, np.count_nonzero(cand | e["clean"])))
        return info["param_error"] <= 0.01 and info["iou_clean"] >= 0.95, info
    if k == "edited":
        pe, re = m["protected_error"], m["roi_error"]
        warned = any("область" in n or "Защищ" in n for n in r["notes"])
        info.update(protected_error=pe, roi_error=re, warned=warned)
        return pe is not None and pe <= 0.05 and (re is None or re <= 0.1 or warned), info
    if k == "unreachable":
        return (not r["reachable"]) and m["iou"] < 0.90, info
    if k == "ambiguous":
        return info["param_error"] <= 0.03 and (r["ambiguity"] is not None or m["iou"] >= 0.98), info
    if k == "family":
        info["family"] = best["family"]
        return best["family"] == e["truth_family"] and info["param_error"] <= 0.01, info
    raise ValueError(k)


def run_benchmark(
    quick: bool = False, token: CancelToken = NEVER, log: Callable[[str], None] | None = None, method: str | None = None
) -> dict[str, Any]:
    method = method or SEARCH["method"]
    exps = experiments()
    if quick:
        exps = [e for e in exps if e["id"] in ("E01", "E02", "E12")]
    if token is NEVER:
        token = CancelToken()
    rows = []
    for i, e in enumerate(exps):
        sub = token.child()
        t0 = time.perf_counter()
        r = run_inverse(
            e["target"],
            e.get("view", VIEW),
            BASE,
            e.get("families", ["julia"]),
            method,
            SEARCH["budget"],
            SEARCH["seed"],
            e.get("resolution", SEARCH["resolution"]),
            align=e.get("align", "none"),
            roi=e.get("roi"),
            protected=e.get("protected"),
            top_k=5,
            baseline=True,
            token=sub,
        )
        ok, info = _judge(e, r)
        b = r["candidates"][0] if r["candidates"] else None
        base = r["baseline"] or {}
        bfree = base.get("best_free", {})
        row = {
            "id": e["id"],
            "title": e["title"],
            "kind": e["kind"],
            "criterion": CRITERIA[e["kind"]],
            "truth": None if e["truth"] is None else [e["truth"].real, e["truth"].imag],
            "recovered": None if b is None or "c_re" not in b["free"] else [b["free"]["c_re"], b["free"]["c_im"]],
            "family": b["family"] if b else None,
            "formula": b["formula"] if b else None,
            "loss": b["loss"] if b else None,
            "metrics": b["metrics"] if b else None,
            "reachable": r["reachable"],
            "ambiguity": r["ambiguity"],
            "notes": r["notes"],
            "evaluations": r["evaluations"],
            "elapsed_s": round(time.perf_counter() - t0, 2),
            "success": ok,
            **info,
            "baseline": {
                "loss": base.get("best_loss"),
                "iou": (base.get("best_metrics") or {}).get("iou"),
                "param_error": (
                    abs(complex(bfree["c_re"], bfree["c_im"]) - e["truth"])
                    if e["truth"] is not None and "c_re" in bfree
                    else None
                ),
                "evaluations": base.get("evaluations"),
            },
        }
        rows.append(row)
        token.progress((i + 1) / len(exps))
        if log:
            log(f"{e['id']} {'OK ' if ok else 'FAIL'} {row.get('param_error')} iou={info.get('iou')}")
    n_ok = sum(r["success"] for r in rows)
    beat = [r for r in rows if r["baseline"]["loss"] is not None and r["loss"] is not None]
    summary = {
        "passed": n_ok,
        "total": len(rows),
        "beats_baseline": sum(r["loss"] < r["baseline"]["loss"] - 1e-9 for r in beat),
        "compared_with_baseline": len(beat),
        "settings": {**SEARCH, "method": method, "target_resolution": RES_TARGET, "base": BASE, "view": VIEW},
        "engine_version": ENGINE_VERSION,
        "algorithm": {"name": ALGORITHM_NAME, "version": ALGORITHM_VERSION},
        "machine": platform.processor() or platform.machine(),
        "python": platform.python_version(),
    }
    return {"criteria": CRITERIA, "experiments": rows, "summary": summary}


def main() -> None:  # pragma: no cover - CLI
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="docs/data/inverse_benchmark.json")
    ap.add_argument("--quick", action="store_true")
    ap.add_argument("--method", default=None, choices=["multilevel", "differential_evolution", "random"])
    a = ap.parse_args()
    t0 = time.perf_counter()
    res = run_benchmark(a.quick, log=print, method=a.method)
    res["summary"]["total_elapsed_s"] = round(time.perf_counter() - t0, 1)
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(res, ensure_ascii=False, indent=1, default=float), encoding="utf-8")
    s = res["summary"]
    print(f"passed {s['passed']}/{s['total']}, beats baseline {s['beats_baseline']}/{s['compared_with_baseline']}")


if __name__ == "__main__":  # pragma: no cover
    main()
