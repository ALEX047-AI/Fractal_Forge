"""Box-counting estimate of fractal (Minkowski–Bouligand) dimension.

For a binary raster mask and box sizes s (pixels) we count N(s) — the number of
s×s boxes containing at least one pixel of the set — and fit

    log N(s) = D · log(1/s) + b

by ordinary least squares over a user-selected range of scales.  The slope D is
an *estimate*: it depends on resolution, the scale range, binarisation and grid
placement.  Optionally several grid offsets are tried for each s and the
minimal count is used (reduces the grid-placement bias).
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np
from scipy.stats import t as student_t

from .. import ENGINE_VERSION
from ..errors import FFError

#: Identity of the estimator.  Bump ``BOXCOUNT_VERSION`` whenever the counting,
#: the default scale range or the regression changes, so that saved studies and
#: exports state which variant produced their numbers.
#: 1.0 — OLS of log N(s) on log(1/s), dyadic sizes 1 … min(W,H)/4, default fit 2 … min(W,H)/8 px,
#: minimum count over ``offsets`` grid shifts, Student-t 95 % CI of the slope.
BOXCOUNT_NAME = "box-counting"
BOXCOUNT_VERSION = "1.0"


def algorithm_info() -> dict[str, Any]:
    """``{name, version, engine}`` recorded next to every measurement for reproducibility."""
    return {"name": BOXCOUNT_NAME, "version": BOXCOUNT_VERSION, "engine": ENGINE_VERSION}


@dataclass
class BoxCountResult:
    sizes: list[int]
    counts: list[int]
    fit_sizes: list[int]
    dimension: float
    intercept: float
    r_squared: float
    stderr: float
    ci95: tuple[float, float]
    local_slopes: list[float | None]
    fill_fraction: float
    warnings: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        rows = []
        for s, n, ls in zip(self.sizes, self.counts, self.local_slopes, strict=True):
            rows.append(
                {
                    "box_size": s,
                    "count": n,
                    "log_inv_size": math.log(1.0 / s),
                    "log_count": math.log(n),
                    "used_in_fit": s in self.fit_sizes,
                    "local_slope": ls,
                }
            )
        return {
            "dimension": self.dimension,
            "intercept": self.intercept,
            "r_squared": self.r_squared,
            "stderr": self.stderr,
            "ci95": list(self.ci95),
            "rows": rows,
            "fit_range": [min(self.fit_sizes), max(self.fit_sizes)] if self.fit_sizes else None,
            "scales_used": len(self.fit_sizes),
            "fill_fraction": self.fill_fraction,
            "warnings": self.warnings,
            "method": "box-counting (OLS on log N vs log 1/s)",
            "algorithm": algorithm_info(),
        }


def count_boxes(mask: np.ndarray, size: int, offsets: int = 1) -> int:
    """Number of size×size boxes that contain a set pixel (minimum over grid offsets)."""
    best = None
    shifts = sorted({round(size * k / offsets) % size for k in range(max(1, offsets))})
    for dy in shifts:
        for dx in shifts if offsets > 1 else (0,):
            m = np.pad(mask, ((dy, 0), (dx, 0)), constant_values=False) if (dy or dx) else mask
            hh, ww = m.shape
            ph, pw = (-hh) % size, (-ww) % size
            if ph or pw:
                m = np.pad(m, ((0, ph), (0, pw)), constant_values=False)
            n = int(m.reshape(m.shape[0] // size, size, m.shape[1] // size, size).any(axis=(1, 3)).sum())
            best = n if best is None else min(best, n)
        if offsets <= 1:
            break
    return int(best or 0)


def default_sizes(shape: tuple[int, int], min_box: int = 1, max_box: int | None = None) -> list[int]:
    limit = max_box or max(2, min(shape) // 4)
    sizes = []
    s = max(1, int(min_box))
    while s <= limit:
        sizes.append(s)
        s *= 2
    return sizes


def linear_fit(x: np.ndarray, y: np.ndarray) -> tuple[float, float, float, float, tuple[float, float]]:
    """OLS slope, intercept, R², slope standard error and 95 % confidence interval."""
    n = len(x)
    xm, ym = x.mean(), y.mean()
    sxx = float(((x - xm) ** 2).sum())
    slope = float(((x - xm) * (y - ym)).sum() / sxx)
    intercept = float(ym - slope * xm)
    resid = y - (slope * x + intercept)
    ss_res = float((resid**2).sum())
    ss_tot = float(((y - ym) ** 2).sum())
    r2 = 1.0 - ss_res / ss_tot if ss_tot > 0 else 1.0
    if n > 2:
        stderr = math.sqrt(ss_res / (n - 2) / sxx)
        q = float(student_t.ppf(0.975, n - 2))
        ci = (slope - q * stderr, slope + q * stderr)
    else:
        stderr = float("nan")
        ci = (float("nan"), float("nan"))
    return slope, intercept, r2, stderr, ci


def box_count_dimension(
    mask: np.ndarray,
    sizes: list[int] | None = None,
    fit_min: int | None = None,
    fit_max: int | None = None,
    offsets: int = 1,
) -> BoxCountResult:
    mask = np.asarray(mask, dtype=bool)
    if mask.ndim != 2 or min(mask.shape) < 8:
        raise FFError("res_mask_shape")
    if not mask.any():
        raise FFError("res_mask_empty")
    if mask.all():
        raise FFError("res_mask_full")
    if not (1 <= offsets <= 8):
        raise FFError("res_offsets")
    sizes = sorted({int(s) for s in (sizes or default_sizes(mask.shape)) if 1 <= int(s) <= min(mask.shape)})
    counts = [count_boxes(mask, s, offsets) for s in sizes]
    pairs = [(s, n) for s, n in zip(sizes, counts, strict=True) if n > 0]
    sizes = [s for s, _ in pairs]
    counts = [n for _, n in pairs]
    lo, hi = fit_min, fit_max
    if lo is None and hi is None:
        # Recommended scaling range: the 1-pixel scale is dominated by rasterisation and boxes
        # larger than 1/8 of the image by finite-size effects (see docs/RESEARCH.md).
        lo, hi = 2, max(4, min(mask.shape) // 8)
        if len([s for s in sizes if lo <= s <= hi]) < 3:
            lo, hi = min(sizes), max(sizes)
    lo = lo or min(sizes)
    hi = hi or max(sizes)
    fit_idx = [i for i, s in enumerate(sizes) if lo <= s <= hi]
    if len(fit_idx) < 3:
        raise FFError("res_few_scales")
    x = np.log(1.0 / np.asarray([sizes[i] for i in fit_idx], dtype=float))
    y = np.log(np.asarray([counts[i] for i in fit_idx], dtype=float))
    slope, intercept, r2, stderr, ci = linear_fit(x, y)
    local: list[float | None] = [None]
    for i in range(1, len(sizes)):
        local.append(math.log(counts[i - 1] / counts[i]) / math.log(sizes[i] / sizes[i - 1]))
    warnings = []
    fill = float(mask.mean())
    if len(fit_idx) < 5:
        warnings.append("Мало масштабов в регрессии (< 5): доверительный интервал широк")
    if r2 < 0.99:
        warnings.append(f"R² = {r2:.4f} < 0.99: зависимость log N от log(1/s) заметно нелинейна в выбранном диапазоне")
    if fill > 0.35:
        warnings.append("Маска занимает большую долю площади: оценка отражает заполненную область, а не границу")
    if max(mask.shape) < 256:
        warnings.append("Низкое разрешение (< 256 px): оценка смещена из-за малого числа масштабов")
    return BoxCountResult(
        sizes,
        counts,
        [sizes[i] for i in fit_idx],
        float(slope),
        intercept,
        r2,
        stderr,
        (float(ci[0]), float(ci[1])),
        local,
        fill,
        warnings,
    )


def box_counting(mask: np.ndarray) -> dict[str, Any]:
    """Legacy MVP API (kept for compatibility): returns the original keys and the extended result."""
    mask = np.asarray(mask, dtype=bool)
    if mask.ndim != 2 or min(mask.shape) < 8:
        raise FFError("res_mask_shape")
    if not mask.any() or mask.all():
        raise FFError("res_mask_mixed")
    sizes = default_sizes(mask.shape, 1, min(mask.shape) // 2)
    res = box_count_dimension(mask, sizes)
    out = res.as_dict()
    out.update(
        {
            "dimension_estimate": res.dimension,
            "box_sizes": res.sizes,
            "occupied_boxes": res.counts,
            "method": "box-counting",
            "warning": "Оценка зависит от разрешения, бинаризации и диапазона масштабов",
        }
    )
    return out
