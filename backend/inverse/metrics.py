"""Similarity metrics between a target mask and a candidate mask.

All metrics are *descriptive*: a high similarity does not mean that the
candidate formula is "the true" formula of the target (see
docs/INVERSE_FRACTAL_DESIGN.md, «Интерпретация метрик»).
"""
from __future__ import annotations

from typing import Any

import numpy as np
from scipy import ndimage


def _safe(num: float, den: float, empty: float = 1.0) -> float:
    return float(num / den) if den > 0 else empty


def iou(a: np.ndarray, b: np.ndarray) -> float:
    return _safe(np.count_nonzero(a & b), np.count_nonzero(a | b))


def dice(a: np.ndarray, b: np.ndarray) -> float:
    return _safe(2 * np.count_nonzero(a & b), np.count_nonzero(a) + np.count_nonzero(b))


def pixel_accuracy(a: np.ndarray, b: np.ndarray, region: np.ndarray | None = None) -> float:
    if region is None:
        return float(np.mean(a == b))
    n = np.count_nonzero(region)
    return _safe(np.count_nonzero((a == b) & region), n)


def normalized_error(a: np.ndarray, b: np.ndarray) -> float:
    """Mismatched pixels divided by the size of the target (≥ 0, 0 = identical)."""
    return _safe(np.count_nonzero(a ^ b), max(np.count_nonzero(a), 1), 0.0)


def boundary(mask: np.ndarray) -> np.ndarray:
    pad = np.pad(mask, 1, constant_values=False)
    inner = pad[1:-1, 1:-1] & pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
    return mask & ~inner


def boundary_distances(a: np.ndarray, b: np.ndarray) -> tuple[float | None, float | None]:
    """Mean symmetric boundary distance and 95th-percentile Hausdorff distance (pixels)."""
    ba, bb = boundary(a), boundary(b)
    if not ba.any() and not bb.any():
        return 0.0, 0.0
    if not ba.any() or not bb.any():
        return None, None
    da = ndimage.distance_transform_edt(~bb)[ba]   # from a's boundary to b's boundary
    db = ndimage.distance_transform_edt(~ba)[bb]
    both = np.concatenate([da, db])
    return float(both.mean()), float(np.percentile(both, 95))


def ssim(a: np.ndarray, b: np.ndarray, sigma: float = 1.5) -> float:
    """Structural similarity (Wang et al. 2004) of the two masks as [0, 1] images, Gaussian window."""
    x = a.astype(np.float64)
    y = b.astype(np.float64)
    c1, c2 = 0.01 ** 2, 0.03 ** 2
    mx = ndimage.gaussian_filter(x, sigma)
    my = ndimage.gaussian_filter(y, sigma)
    sxx = ndimage.gaussian_filter(x * x, sigma) - mx * mx
    syy = ndimage.gaussian_filter(y * y, sigma) - my * my
    sxy = ndimage.gaussian_filter(x * y, sigma) - mx * my
    m = ((2 * mx * my + c1) * (2 * sxy + c2)) / ((mx * mx + my * my + c1) * (sxx + syy + c2))
    return float(m.mean())


def region_error(a: np.ndarray, b: np.ndarray, region: np.ndarray | None) -> float | None:
    """Fraction of mismatched pixels inside ``region`` (None when there is no region)."""
    if region is None or not region.any():
        return None
    return float(np.count_nonzero((a ^ b) & region) / np.count_nonzero(region))


def all_metrics(target: np.ndarray, cand: np.ndarray, roi: np.ndarray | None = None,
                protected: np.ndarray | None = None) -> dict[str, Any]:
    bmean, bhd = boundary_distances(target, cand)
    outside = None
    if roi is not None and roi.any():
        outside = region_error(target, cand, ~roi)
    return {
        "iou": iou(target, cand),
        "dice": dice(target, cand),
        "pixel_accuracy": pixel_accuracy(target, cand),
        "normalized_error": normalized_error(target, cand),
        "boundary_mean_px": bmean,
        "boundary_hd95_px": bhd,
        "ssim": ssim(target, cand),
        "roi_error": region_error(target, cand, roi),
        "outside_error": outside,
        "protected_error": region_error(target, cand, protected),
    }
