"""Reproducible numerical audit of the box-counting estimator.

Run::

    python -m backend.research.studies --out docs/data/research_study.json [--quick]

The study measures how the dimension estimate of the reference structures of
``backend.research.references`` (with known similarity / Hausdorff dimension)
reacts to

* raster resolution (256 … 2048 px);
* the scale range of the regression;
* the binarisation threshold (Otsu vs fixed) of an anti-aliased rendering;
* thickness of the boundary (1, 2, 3 px);
* lossy JPEG round-trip (quality 95 / 75 / 40);
* additive Gaussian noise and salt-and-pepper noise (+ a 3×3 median filter);
* the number of scales in the fit (width of the 95 % CI) and the empirical
  spread under grid placement (random sub-pixel-free shifts).

Every number in the output file is produced by an actual run of this module
(deterministic: fixed seeds).  The results are *numerical estimates on a finite
raster*, not proofs of any mathematical statement.
"""

from __future__ import annotations

import argparse
import io
import json
import math
import platform
import sys
import time
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

import numpy as np
import PIL
import scipy
from PIL import Image
from scipy.ndimage import median_filter

from .. import ENGINE_VERSION
from ..errors import FFError
from .batch import boundary_of
from .boxcount import algorithm_info, box_count_dimension
from .experiments import otsu
from .references import REFERENCES, reference_mask

SCHEMA = "fractalforge.validation-study.v1"
REF_IDS = [r["id"] for r in REFERENCES]
THEORY = {r["id"]: float(r["theory"]) for r in REFERENCES}
# dimension of the *boundary* of each reference set (closed sets with empty interior are their own boundary)
BOUNDARY_THEORY = {**THEORY, "square": 1.0}


# ------------------------------------------------------------------ image degradations (pure functions)


def mask_to_gray(mask: np.ndarray) -> np.ndarray:
    """Dark structure (0.0) on a white background (1.0)."""
    return np.where(mask, 0.0, 1.0)


def antialiased_gray(rid: str, n: int, factor: int = 4) -> np.ndarray:
    """Gray image of a reference rendered at ``factor·n`` and box-downsampled to ``n``.

    Each output pixel holds ``1 − coverage``: the edges of the structure become
    intermediate gray levels, as in a real anti-aliased picture or a scan.
    """
    big = reference_mask(rid, n * factor).astype(np.float64)
    cov = big.reshape(n, factor, n, factor).mean(axis=(1, 3))
    return 1.0 - cov


def thicken(mask: np.ndarray, width: int) -> np.ndarray:
    """Dilate by a ``width × width`` square (width 1 = unchanged)."""
    if width < 1:
        raise FFError("res_line_width")
    out = mask.copy()
    h, w = mask.shape
    for dy in range(width):
        for dx in range(width):
            if dy or dx:
                out[dy:, dx:] |= mask[: h - dy, : w - dx]
    return out


def jpeg_roundtrip(gray: np.ndarray, quality: int) -> np.ndarray:
    """Encode ``gray`` (0..1) as an 8-bit JPEG with Pillow and decode it back."""
    if not (1 <= quality <= 100):
        raise FFError("res_jpeg_quality")
    img = Image.fromarray(np.clip(np.round(gray * 255), 0, 255).astype(np.uint8), "L")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=int(quality))
    return np.asarray(Image.open(io.BytesIO(buf.getvalue())).convert("L"), dtype=np.float64) / 255.0


def add_gaussian_noise(gray: np.ndarray, sigma: float, seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    return np.clip(gray + rng.normal(0.0, sigma, gray.shape), 0.0, 1.0) if sigma > 0 else gray.copy()


def salt_and_pepper(gray: np.ndarray, p: float, seed: int) -> np.ndarray:
    """Set a fraction ``p`` of pixels to 0 or 1 (half each), independently."""
    if not (0 <= p <= 1):
        raise FFError("res_noise_fraction")
    rng = np.random.default_rng(seed)
    out = gray.copy()
    u = rng.random(gray.shape)
    out[u < p / 2] = 0.0
    out[(u >= p / 2) & (u < p)] = 1.0
    return out


def median3(gray: np.ndarray) -> np.ndarray:
    return median_filter(gray, size=3, mode="nearest")


def changed_fraction(a: np.ndarray, b: np.ndarray) -> float:
    return float((a != b).mean())


# ------------------------------------------------------------------ measurement


def estimate(mask: np.ndarray, fit_min: int | None = 2, fit_max: int | None = None) -> dict[str, Any]:
    n = min(mask.shape)
    r = box_count_dimension(mask, fit_min=fit_min, fit_max=fit_max or n // 8)
    return {
        "D": r.dimension,
        "ci_low": r.ci95[0],
        "ci_high": r.ci95[1],
        "ci_width": r.ci95[1] - r.ci95[0],
        "stderr": r.stderr,
        "r2": r.r_squared,
        "scales": len(r.fit_sizes),
        "fit_range": [min(r.fit_sizes), max(r.fit_sizes)],
    }


def _row(rid: str, est: dict[str, Any], theory: float | None = None, **extra: Any) -> dict[str, Any]:
    th = THEORY[rid] if theory is None else theory
    return {"ref": rid, "theory": th, **extra, **est, "error": est["D"] - th}


# ------------------------------------------------------------------ study sections


def study_resolution(refs: Iterable[str], sizes: Iterable[int]) -> list[dict[str, Any]]:
    return [_row(rid, estimate(reference_mask(rid, n)), n=n) for rid in refs for n in sizes]


def study_fit_range(refs: Iterable[str], n: int, ranges: Iterable[tuple[int, int]]) -> list[dict[str, Any]]:
    out = []
    for rid in refs:
        m = reference_mask(rid, n)
        for lo, hi in ranges:
            out.append(_row(rid, estimate(m, lo, hi), n=n, fit_min=lo, fit_max=hi))
    return out


def study_threshold(refs: Iterable[str], n: int, thresholds: Iterable[float], factor: int = 4) -> list[dict[str, Any]]:
    out = []
    for rid in refs:
        gray = antialiased_gray(rid, n, factor)
        ideal = reference_mask(rid, n)
        out.append(_row(rid, estimate(ideal), n=n, method="ideal binary raster", threshold=None))
        t_otsu = otsu(gray)
        for label, thr in [("otsu", t_otsu)] + [("fixed", float(t)) for t in thresholds]:
            m = gray < thr
            if not m.any() or m.all():
                out.append(
                    {
                        "ref": rid,
                        "theory": THEORY[rid],
                        "n": n,
                        "method": label,
                        "threshold": thr,
                        "D": None,
                        "error": None,
                        "note": "пустая или полная маска",
                    }
                )
                continue
            out.append(_row(rid, estimate(m), n=n, method=label, threshold=thr, fill=float(m.mean())))
    return out


def study_thickness(refs: Iterable[str], n: int, widths: Iterable[int]) -> list[dict[str, Any]]:
    out = []
    for rid in refs:
        b = boundary_of(reference_mask(rid, n))
        for w in widths:
            out.append(_row(rid, estimate(thicken(b, w)), theory=BOUNDARY_THEORY[rid], n=n, width=w))
    return out


def study_jpeg(refs: Iterable[str], n: int, qualities: Iterable[int], factor: int = 4) -> list[dict[str, Any]]:
    """JPEG round-trip of the binary raster and of the anti-aliased rendering; Otsu binarisation after."""
    out = []
    for rid in refs:
        ideal = reference_mask(rid, n)
        sources = {"binary": mask_to_gray(ideal), "antialiased": antialiased_gray(rid, n, factor)}
        for src, gray in sources.items():
            base = gray < otsu(gray)
            out.append(_row(rid, estimate(base), n=n, source=src, quality="png (lossless)", changed=0.0))
            for q in qualities:
                g2 = jpeg_roundtrip(gray, q)
                m = g2 < otsu(g2)
                out.append(_row(rid, estimate(m), n=n, source=src, quality=q, changed=changed_fraction(m, base)))
    return out


def _repeat(fn: Callable[[int], tuple[np.ndarray, float]], seeds: Iterable[int]) -> dict[str, Any]:
    """Run ``fn(seed) -> (mask, threshold)`` for several seeds; mean and spread of D."""
    ds, thr, fill = [], [], []
    for s in seeds:
        m, t = fn(s)
        ds.append(estimate(m)["D"])
        thr.append(t)
        fill.append(float(m.mean()))
    a = np.asarray(ds)
    return {
        "D": float(a.mean()),
        "D_std": float(a.std(ddof=1)) if len(a) > 1 else 0.0,
        "runs": len(a),
        "D_runs": [float(x) for x in a],
        "threshold_mean": float(np.mean(thr)),
        "fill_mean": float(np.mean(fill)),
    }


def _binarise(g: np.ndarray, mode: str) -> tuple[np.ndarray, float]:
    t = otsu(g) if mode == "otsu" else float(mode)
    return g < t, t


def study_noise(  # noqa: PLR0917 - positional rows of the study table
    refs: Iterable[str],
    n: int,
    sigmas: Iterable[float],
    ps: Iterable[float],
    seeds: Iterable[int] = (1, 2, 3),
    median_ps: Iterable[float] = (),
    gauss_modes: Iterable[str] = ("otsu", "0.5"),
) -> list[dict[str, Any]]:
    """Gaussian noise (Otsu and fixed threshold 0.5), salt-and-pepper (Otsu), salt-and-pepper + median 3×3."""
    out = []
    seeds = list(seeds)
    for rid in refs:
        gray = mask_to_gray(reference_mask(rid, n))
        base = {"ref": rid, "theory": THEORY[rid], "n": n}
        for mode in gauss_modes:
            for s in sigmas:
                r = _repeat(
                    lambda seed, s=s, mode=mode, gray=gray: _binarise(add_gaussian_noise(gray, s, seed), mode), seeds
                )
                out.append(
                    {
                        **base,
                        "noise": "gaussian",
                        "level": s,
                        "binarisation": mode,
                        "filter": None,
                        **r,
                        "error": r["D"] - THEORY[rid],
                    }
                )
        for p in ps:
            r = _repeat(lambda seed, p=p, gray=gray: _binarise(salt_and_pepper(gray, p, seed), "otsu"), seeds)
            out.append(
                {
                    **base,
                    "noise": "salt-and-pepper",
                    "level": p,
                    "binarisation": "otsu",
                    "filter": None,
                    **r,
                    "error": r["D"] - THEORY[rid],
                }
            )
        for p in median_ps:
            try:
                r = _repeat(
                    lambda seed, p=p, gray=gray: _binarise(median3(salt_and_pepper(gray, p, seed)), "otsu"), seeds
                )
                out.append(
                    {
                        **base,
                        "noise": "salt-and-pepper",
                        "level": p,
                        "binarisation": "otsu",
                        "filter": "median 3×3",
                        **r,
                        "error": r["D"] - THEORY[rid],
                    }
                )
            except ValueError as exc:  # the filter may erase thin structures completely
                out.append(
                    {
                        **base,
                        "noise": "salt-and-pepper",
                        "level": p,
                        "binarisation": "otsu",
                        "filter": "median 3×3",
                        "D": None,
                        "error": None,
                        "note": str(exc),
                    }
                )
    return out


def study_uncertainty(refs: Iterable[str], n: int, fit_min: int = 2) -> list[dict[str, Any]]:
    """CI width of the slope as a function of the number of scales in the fit."""
    out = []
    for rid in refs:
        m = reference_mask(rid, n)
        hi = fit_min * 4
        while hi <= n // 4:
            out.append(_row(rid, estimate(m, fit_min, hi), n=n, fit_min=fit_min, fit_max=hi))
            hi *= 2
    return out


def study_ci_coverage(refs: Iterable[str], sizes: Iterable[int]) -> list[dict[str, Any]]:
    """Does the 95 % CI of the default fit (2 … n/8 px) contain the theoretical dimension?

    The CI only describes the scatter of log N(s) around the fitted line; a
    systematic (finite-raster) bias shifts the whole line, so the interval can
    be narrow and still miss the true value.  This table makes that visible.
    """
    out = []
    for n in sizes:
        for rid in refs:
            est = estimate(reference_mask(rid, n))
            lo, hi = est["ci_low"], est["ci_high"]
            theory = THEORY[rid]
            out.append(
                _row(
                    rid,
                    est,
                    theory,
                    n=n,
                    ci_contains_theory=bool(lo <= theory <= hi),
                    distance_to_ci=0.0 if lo <= theory <= hi else float(min(abs(theory - lo), abs(theory - hi))),
                )
            )
    return out


def study_grid_shift(
    refs: Iterable[str], n: int, shifts: int = 16, margin: int = 64, seed: int = 7
) -> list[dict[str, Any]]:
    """Empirical spread of D when the same structure is translated relative to the box grid."""
    out = []
    rng = np.random.default_rng(seed)
    offs = [(int(a), int(b)) for a, b in rng.integers(0, margin, size=(shifts, 2))]
    for rid in refs:
        m = reference_mask(rid, n)
        ests = []
        for dy, dx in offs:
            canvas = np.zeros((n + margin, n + margin), bool)
            canvas[dy : dy + n, dx : dx + n] = m
            ests.append(estimate(canvas, 2, n // 8))
        d = np.array([e["D"] for e in ests])
        half = np.array([e["ci_width"] / 2 for e in ests])
        canvas = np.zeros((n + margin, n + margin), bool)
        canvas[:n, :n] = m
        out.append(
            {
                "ref": rid,
                "theory": THEORY[rid],
                "n": n,
                "shifts": shifts,
                "D_aligned": estimate(m, 2, n // 8)["D"],
                "D_canvas_no_shift": estimate(canvas, 2, n // 8)["D"],
                "D_mean": float(d.mean()),
                "D_std": float(d.std(ddof=1)),
                "D_min": float(d.min()),
                "D_max": float(d.max()),
                "mean_ci_half_width": float(half.mean()),
                "error": float(d.mean() - THEORY[rid]),
            }
        )
    return out


# ------------------------------------------------------------------ full run

FULL = {
    "refs": REF_IDS,
    "resolutions": [256, 512, 1024, 2048],
    "fit_n": 1024,
    "fit_ranges": [(1, 256), (1, 128), (2, 256), (2, 128), (2, 64), (2, 32), (4, 128), (8, 128)],
    "thr_n": 1024,
    "thresholds": [0.1, 0.25, 0.5, 0.75, 0.9],
    "aa_factor": 4,
    "thick_n": 1024,
    "widths": [1, 2, 3],
    "jpeg_n": 1024,
    "qualities": [95, 75, 40],
    "noise_n": 1024,
    "sigmas": [0.0, 0.1, 0.2, 0.3, 0.4],
    "ps": [0.0, 0.0005, 0.001, 0.005, 0.01, 0.05],
    "median_ps": [0.01, 0.05],
    "seeds": [1, 2, 3],
    "unc_n": 2048,
    "shift_n": 1024,
    "shifts": 16,
}
QUICK = {
    "refs": ["square", "sierpinski", "koch"],
    "resolutions": [128, 256],
    "fit_n": 256,
    "fit_ranges": [(1, 64), (2, 32)],
    "thr_n": 128,
    "thresholds": [0.5],
    "aa_factor": 2,
    "thick_n": 128,
    "widths": [1, 2],
    "jpeg_n": 128,
    "qualities": [75],
    "noise_n": 128,
    "sigmas": [0.0, 0.2],
    "ps": [0.0, 0.01],
    "median_ps": [0.01],
    "seeds": [1, 2],
    "unc_n": 256,
    "shift_n": 128,
    "shifts": 3,
}


def run_all(quick: bool = False, log: Callable[[str], None] = lambda s: None) -> dict[str, Any]:
    cfg = QUICK if quick else FULL
    refs = cfg["refs"]
    t0 = time.perf_counter()
    sections: dict[str, Any] = {}
    steps: list[tuple[str, Callable[[], list[dict[str, Any]]]]] = [
        ("resolution", lambda: study_resolution(refs, cfg["resolutions"])),
        ("fit_range", lambda: study_fit_range(refs, cfg["fit_n"], cfg["fit_ranges"])),
        ("threshold", lambda: study_threshold(refs, cfg["thr_n"], cfg["thresholds"], cfg["aa_factor"])),
        ("thickness", lambda: study_thickness(refs, cfg["thick_n"], cfg["widths"])),
        ("jpeg", lambda: study_jpeg(refs, cfg["jpeg_n"], cfg["qualities"], cfg["aa_factor"])),
        ("noise", lambda: study_noise(refs, cfg["noise_n"], cfg["sigmas"], cfg["ps"], cfg["seeds"], cfg["median_ps"])),
        ("uncertainty", lambda: study_uncertainty(refs, cfg["unc_n"])),
        ("grid_shift", lambda: study_grid_shift(refs, cfg["shift_n"], cfg["shifts"])),
    ]
    timings = {}
    for name, fn in steps:
        t = time.perf_counter()
        sections[name] = fn()
        timings[name] = round(time.perf_counter() - t, 2)
        log(f"{name}: {len(sections[name])} rows, {timings[name]} s")
    return {
        "schema": SCHEMA,
        "engine": ENGINE_VERSION,
        "algorithm": algorithm_info(),
        "quick": quick,
        "generated_unix": time.time(),
        "environment": {
            "python": sys.version.split()[0],
            "numpy": np.__version__,
            "pillow": PIL.__version__,
            "scipy": scipy.__version__,
            "platform": platform.platform(),
        },
        "settings": dict(cfg),
        "references": [
            {
                "id": r["id"],
                "formula": r["formula"],
                "theory": THEORY[r["id"]],
                "boundary_theory": BOUNDARY_THEORY[r["id"]],
            }
            for r in REFERENCES
            if r["id"] in refs
        ],
        "method": "box-counting, OLS log N(s) ~ D log(1/s); default fit 2 … n/8 px; one grid (offsets=1)",
        "disclaimer": "Численные оценки на конечном растре, а не доказательства",
        "sections": sections,
        "timings_s": timings,
        "elapsed_s": round(time.perf_counter() - t0, 2),
    }


def clean_json(o: Any) -> Any:
    """Convert numpy scalars / tuples and replace non-finite floats by None (strict JSON)."""
    if isinstance(o, dict):
        return {str(k): clean_json(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [clean_json(v) for v in o]
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (float, np.floating)):
        return float(o) if math.isfinite(float(o)) else None
    return o


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Numerical audit of the box-counting estimator")
    ap.add_argument("--out", default="docs/data/research_study.json")
    ap.add_argument("--quick", action="store_true", help="small rasters (smoke test)")
    ap.add_argument("--ci-audit", default=None, help="only the CI coverage table (2 … n/8 px) into this JSON file")
    args = ap.parse_args(argv)
    if args.ci_audit:
        rows = study_ci_coverage(REF_IDS, (512, 1024, 2048))
        doc = {"schema": SCHEMA + "#ci-coverage", "engine": ENGINE_VERSION, "algorithm": algorithm_info(), "rows": rows}
        Path(args.ci_audit).write_text(json.dumps(clean_json(doc), ensure_ascii=False, indent=1), encoding="utf-8")
        for r in rows:
            print(r["ref"], r["n"], round(r["D"], 4), r["ci_contains_theory"], flush=True)
        return 0
    res = run_all(args.quick, log=lambda s: print(s, flush=True))
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(clean_json(res), ensure_ascii=False, indent=1, allow_nan=False)
    out.write_text(text, encoding="utf-8")
    print(f"written {out} ({len(text) // 1024} KB) in {res['elapsed_s']} s")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
