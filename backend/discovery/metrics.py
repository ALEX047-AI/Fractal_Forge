"""Measurable image criteria used by Fractal Discovery.

All weighted metrics are normalised to [0, 1] and computed from the *field*
(escape values / masks), not from colours, so they do not depend on the
palette.  They describe information content and structure; none of them
measures "beauty", and a high score only means "worth a closer look".

Weighted criteria (enter ``score``): ``entropy``, ``edge_density``,
``complexity``, ``diversity``, ``dimension``.

Descriptive extras (reported, never weighted, so the score of a given
configuration does not depend on them): ``dimension_raw`` with its fit
quality (``dimension_r2``, ``dimension_ci95``, ``dimension_scales``),
``boundary_fraction`` and ``inside_fraction``.
"""

from __future__ import annotations

import math
import zlib
from typing import Any

import numpy as np

from ..core.field import NEWTON, Field
from ..research.boxcount import BoxCountResult, algorithm_info, box_count_dimension

#: version of the metric definitions below (bump when a value for the same field can change)
METRICS_VERSION = "1.1"


def _normalised_value(f: Field) -> np.ndarray:
    """Map the field to [0, 1] (inside = 0) for texture metrics."""
    v = f.value.astype(np.float64)
    out = np.zeros(v.shape)
    ok = (~f.inside) & np.isfinite(v)
    if f.kind == NEWTON and f.extra is not None:
        roots = max(int(f.meta.get("roots", 3)), 1)
        out[ok] = (f.extra[ok].astype(float) + 1) / (roots + 1) * 0.7 + 0.3 * np.exp(-v[ok] * 0.05)
        return out
    if ok.any():
        lv = np.log1p(np.maximum(v[ok], 0))
        lo, hi = float(lv.min()), float(lv.max())
        out[ok] = (lv - lo) / (hi - lo) if hi > lo else 0.5
    return out


def entropy(t: np.ndarray, bins: int = 64) -> float:
    hist, _ = np.histogram(t, bins=bins, range=(0, 1))
    p = hist[hist > 0] / t.size
    return float(-(p * np.log2(p)).sum() / math.log2(bins))


def edge_density(t: np.ndarray, threshold: float = 0.04) -> float:
    gx = np.abs(np.diff(t, axis=1))
    gy = np.abs(np.diff(t, axis=0))
    edges = (gx[:-1, :] > threshold) | (gy[:, :-1] > threshold)
    return float(edges.mean())


def compression_complexity(t: np.ndarray) -> float:
    q = np.clip(t * 255, 0, 255).astype(np.uint8).tobytes()
    if not q:
        return 0.0
    return float(min(1.0, len(zlib.compress(q, 6)) / len(q)))


def block_diversity(t: np.ndarray, block: int = 8) -> float:
    h, w = (t.shape[0] // block) * block, (t.shape[1] // block) * block
    if h == 0 or w == 0:
        return 0.0
    b = t[:h, :w].reshape(h // block, block, w // block, block)
    std = b.std(axis=(1, 3))
    return float((std > 0.03).mean())


def boundary_fit(f: Field) -> BoxCountResult | None:
    """Box-counting fit of the set boundary (pixels of the set touching the complement).

    This is an *estimate* on a small raster: with the default scale range
    2 … min(W, H)/8 px only a few scales enter the regression, so the value is
    biased (usually low for thin boundaries) and its confidence interval is wide
    (docs/SCIENTIFIC_VALIDATION_RESEARCH.md).  ``None`` when the boundary has
    fewer than 64 pixels or the raster is smaller than 64 px.
    """
    bnd = f.boundary()
    if bnd.sum() < 64 or min(bnd.shape) < 64:
        return None
    try:
        return box_count_dimension(bnd)
    except ValueError:
        return None


def boundary_dimension(f: Field) -> float | None:
    fit = boundary_fit(f)
    return None if fit is None else fit.dimension


def boundary_fraction(f: Field) -> float:
    """Share of pixels on the set boundary: how much of the frame is "edge of the set"."""
    return float(f.boundary().mean())


METRIC_KEYS = ("entropy", "edge_density", "complexity", "diversity", "dimension")
DEFAULT_WEIGHTS = {"entropy": 1.0, "edge_density": 1.0, "complexity": 1.0, "diversity": 1.0, "dimension": 0.5}


def evaluate(f: Field, weights: dict[str, float] | None = None) -> dict[str, Any]:
    t = _normalised_value(f)
    m = {
        "entropy": entropy(t),
        "edge_density": min(1.0, edge_density(t) * 2.5),
        "complexity": compression_complexity(t),
        "diversity": block_diversity(t),
    }
    fit = boundary_fit(f)
    d = None if fit is None else fit.dimension
    m["dimension_raw"] = d
    m["dimension_r2"] = None if fit is None else float(fit.r_squared)
    m["dimension_ci95"] = None if fit is None else [float(fit.ci95[0]), float(fit.ci95[1])]
    m["dimension_scales"] = None if fit is None else len(fit.fit_sizes)
    m["boundary_fraction"] = boundary_fraction(f)
    m["dimension"] = float(np.clip((d or 1.0) - 1.0, 0.0, 1.0))
    m["inside_fraction"] = float(f.inside.mean())
    w = {**DEFAULT_WEIGHTS, **(weights or {})}
    total_w = sum(max(0.0, w[k]) for k in METRIC_KEYS) or 1.0
    score = sum(max(0.0, w[k]) * m[k] for k in METRIC_KEYS) / total_w
    # Degenerate images (almost everything inside or nearly uniform) are penalised explicitly.
    if m["inside_fraction"] > 0.97 or m["diversity"] < 0.02:
        score *= 0.2
    m["score"] = float(score)
    return m


def metrics_info() -> dict[str, object]:
    """Versions of the metric definitions and of the box-counting estimator."""
    return {"name": "discovery-metrics", "version": METRICS_VERSION, "boxcount": algorithm_info()}
