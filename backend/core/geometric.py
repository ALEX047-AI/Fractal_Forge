"""Geometric and IFS fractals rasterised inside an arbitrary viewport.

* Sierpinski triangle — exact level-``depth`` approximation via the binary
  digit rule (the gasket with vertices (0,0),(1,0),(0,1) in affine coordinates is
  the set of points whose binary digits are never simultaneously 1).
* Sierpinski carpet, Cantor dust — base-3 digit rules (reference structures).
* Koch snowflake — exact polyline of 3·4^depth segments, rasterised by
  clipped segment sampling (optionally filled with PIL).
* Heighway dragon — turn sequence of the paper-folding curve.
* Barnsley fern — iterated function system, vectorised chaos game with many
  independent chains and a fixed seed (fully reproducible).

All functions return a boolean mask (and, for IFS, a hit-count histogram).
"""

from __future__ import annotations

import math

import numpy as np
from PIL import Image, ImageDraw

from ..errors import FFError
from .cancel import NEVER, CancelToken
from .viewport import Viewport

#: smallest chaos-game size accepted (fewer points give a visibly noisy density)
MIN_IFS_POINTS = 1000
_IFS_CHECK_EVERY = 64
#: base-3 digit extraction needs t < 1 (t = 1 would produce the digit 3)
_BELOW_ONE = 1 - 1e-15

SQ3 = math.sqrt(3.0)
# Equilateral Sierpinski triangle with side 2 centred near the origin.
TRI = np.array([[-1.0, -SQ3 / 3], [1.0, -SQ3 / 3], [0.0, 2 * SQ3 / 3]])


def _affine_uv(x: np.ndarray, y: np.ndarray, p0, p1, p2) -> tuple[np.ndarray, np.ndarray]:
    e1 = np.asarray(p1) - np.asarray(p0)
    e2 = np.asarray(p2) - np.asarray(p0)
    det = e1[0] * e2[1] - e1[1] * e2[0]
    dx, dy = x - p0[0], y - p0[1]
    u = (dx * e2[1] - dy * e2[0]) / det
    v = (e1[0] * dy - e1[1] * dx) / det
    return u, v


def _check_depth(fractal: str, depth: int, lo: int, hi: int) -> None:
    if not (lo <= depth <= hi):
        raise FFError("depth_range", fractal=fractal, lo=lo, hi=hi)


def effective_depth(depth: int, size: float, pixel: float, base: int) -> int:
    """Deepest recursion level whose cells are still at least one pixel wide.

    Deeper levels produce sub-pixel pieces that point sampling would miss, so the
    raster would show a thinned (biased) set; the resolution-limited level is the
    best raster approximation of the limit set.
    """
    limit = math.floor(math.log(max(size / pixel, 1.0), base))
    return max(0, min(depth, limit))


def sierpinski_mask(vp: Viewport, depth: int = 8) -> np.ndarray:
    """Level-``depth`` Sierpinski triangle (vertices ``TRI``), limited to the pixel resolution."""
    _check_depth("sierpinski", depth, 0, 24)
    depth = effective_depth(depth, 2.0, vp.pixel_size, 2)
    x, y = vp.grid()
    u, v = _affine_uv(x, y, TRI[0], TRI[1], TRI[2])
    inside = (u >= 0) & (v >= 0) & (u + v <= 1)
    scale = float(2**depth)
    su, sv = u * scale, v * scale
    i = np.floor(su).astype(np.int64)
    j = np.floor(sv).astype(np.int64)
    fu, fv = su - i, sv - j
    keep = ((i & j) == 0) & (fu + fv <= 1.0)
    return inside & keep


def _base3_rule(t: np.ndarray, depth: int) -> list[np.ndarray]:
    digits = []
    w = t.copy()
    for _ in range(depth):
        w = w * 3.0
        d = np.floor(w)
        digits.append(d.astype(np.int8))
        w = w - d
    return digits


def carpet_mask(vp: Viewport, depth: int = 5) -> np.ndarray:
    """Sierpinski carpet on [-1, 1]^2."""
    _check_depth("carpet", depth, 0, 12)
    depth = effective_depth(depth, 2.0, vp.pixel_size, 3)
    x, y = vp.grid()
    u, v = (x + 1) / 2, (y + 1) / 2
    inside = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
    du, dv = _base3_rule(np.clip(u, 0, _BELOW_ONE), depth), _base3_rule(np.clip(v, 0, _BELOW_ONE), depth)
    for a, b in zip(du, dv, strict=True):
        inside &= ~((a == 1) & (b == 1))
    return inside


def cantor_dust_mask(vp: Viewport, depth: int = 5) -> np.ndarray:
    """Cartesian product of two middle-third Cantor sets on [-1, 1]^2."""
    _check_depth("cantor", depth, 0, 12)
    depth = effective_depth(depth, 2.0, vp.pixel_size, 3)
    x, y = vp.grid()
    u, v = (x + 1) / 2, (y + 1) / 2
    inside = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
    for a, b in zip(
        _base3_rule(np.clip(u, 0, _BELOW_ONE), depth), _base3_rule(np.clip(v, 0, _BELOW_ONE), depth), strict=True
    ):
        inside &= (a != 1) & (b != 1)
    return inside


# ---------------------------------------------------------------- polylines


def koch_points(depth: int) -> np.ndarray:
    """Closed Koch snowflake polyline (N+1, 2), outward bumps, circumradius 1."""
    _check_depth("koch", depth, 0, 8)
    ang = np.pi / 2 + np.arange(3) * -2 * np.pi / 3  # clockwise
    pts = np.stack([np.cos(ang), np.sin(ang)], axis=1)
    pts = np.vstack([pts, pts[:1]])
    rot = np.array([[0.5, -SQ3 / 2], [SQ3 / 2, 0.5]])  # +60 degrees
    for _ in range(depth):
        a, b = pts[:-1], pts[1:]
        d = (b - a) / 3.0
        p1 = a + d
        p3 = a + 2 * d
        p2 = p1 + d @ rot.T
        seg = np.stack([a, p1, p2, p3], axis=1).reshape(-1, 2)
        pts = np.vstack([seg, pts[-1:]])
    return pts


def dragon_points(depth: int) -> np.ndarray:
    """Heighway dragon polyline with 2^depth segments from (0,0) to (1,0)."""
    _check_depth("dragon", depth, 1, 20)
    n = 2**depth
    k = np.arange(1, n, dtype=np.int64)
    right = (((k & -k) << 1) & k) != 0
    turn = np.where(right, -1, 1)
    direction = np.concatenate([[0], np.cumsum(turn)]) % 4
    steps = np.array([[1, 0], [0, 1], [-1, 0], [0, -1]], dtype=np.float64)[direction]
    pts = np.vstack([[0.0, 0.0], np.cumsum(steps, axis=0)])
    end = pts[-1]
    # similarity transform mapping end -> (1, 0)
    zc = pts[:, 0] + 1j * pts[:, 1]
    zc = zc / complex(end[0], end[1])
    return np.stack([zc.real, zc.imag], axis=1)


def _clip_segments(a: np.ndarray, b: np.ndarray, lo: np.ndarray, hi: np.ndarray):
    """Vectorised Liang–Barsky clipping of segments a->b to the box [lo, hi]."""
    d = b - a
    t0 = np.zeros(len(a))
    t1 = np.ones(len(a))
    ok = np.ones(len(a), dtype=bool)
    with np.errstate(divide="ignore", invalid="ignore"):
        for k in range(2):
            for p, q in ((-d[:, k], a[:, k] - lo[k]), (d[:, k], hi[k] - a[:, k])):
                par = p == 0
                ok &= ~(par & (q < 0))
                r = q / p
                neg = (p < 0) & ~par
                pos = (p > 0) & ~par
                t0 = np.where(neg, np.maximum(t0, r), t0)
                t1 = np.where(pos, np.minimum(t1, r), t1)
    ok &= t0 <= t1
    a2 = a + d * t0[:, None]
    b2 = a + d * t1[:, None]
    return a2[ok], b2[ok]


def rasterize_polyline(
    vp: Viewport, pts: np.ndarray, token: CancelToken = NEVER, max_samples: int = 40_000_000
) -> np.ndarray:
    """Mark every pixel crossed by the polyline (1-pixel wide curve).

    Segments are clipped to the raster and sampled every half pixel, so no
    crossed pixel is skipped; ``max_samples`` bounds the memory of that sampling.
    """
    px, py = vp.to_pixel(pts[:, 0], pts[:, 1])
    P = np.stack([np.asarray(px, dtype=np.float64), np.asarray(py, dtype=np.float64)], axis=1)
    a, b = P[:-1], P[1:]
    lo = np.array([-1.0, -1.0])
    hi = np.array([vp.width + 1.0, vp.height + 1.0])
    a, b = _clip_segments(a, b, lo, hi)
    mask = np.zeros((vp.height, vp.width), dtype=bool)
    if len(a) == 0:
        return mask
    length = np.hypot(*(b - a).T)
    k = np.ceil(length * 2.0).astype(np.int64) + 1
    total = int(k.sum())
    if total > max_samples:
        raise FFError("rasterize_too_many_segments")
    token.check()
    seg = np.repeat(np.arange(len(a)), k)
    start = np.cumsum(k) - k
    local = np.arange(total) - np.repeat(start, k)
    t = local / np.maximum(np.repeat(k, k) - 1, 1)
    xy = a[seg] + (b[seg] - a[seg]) * t[:, None]
    xi = np.floor(xy[:, 0]).astype(np.int64)
    yi = np.floor(xy[:, 1]).astype(np.int64)
    ok = (xi >= 0) & (xi < vp.width) & (yi >= 0) & (yi < vp.height)
    mask[yi[ok], xi[ok]] = True
    return mask


def fill_polygon(vp: Viewport, pts: np.ndarray) -> np.ndarray:
    """Pixels inside the closed polygon ``pts`` (plane coordinates), filled by PIL."""
    px, py = vp.to_pixel(pts[:, 0], pts[:, 1])
    # PIL works in int32 pixel coordinates; far-away vertices are clamped without changing the visible part
    lim = 8.0 * max(vp.width, vp.height)
    coords = list(zip(np.clip(px, -lim, lim).tolist(), np.clip(py, -lim, lim).tolist(), strict=True))
    img = Image.new("1", (vp.width, vp.height), 0)
    ImageDraw.Draw(img).polygon(coords, fill=1)
    return np.array(img, dtype=bool)


# ---------------------------------------------------------------- IFS

BARNSLEY = np.array(
    [
        # a, b, c, d, e, f, probability   (x' = a x + b y + e, y' = c x + d y + f)
        [0.00, 0.00, 0.00, 0.16, 0.0, 0.00, 0.01],
        [0.85, 0.04, -0.04, 0.85, 0.0, 1.60, 0.85],
        [0.20, -0.26, 0.23, 0.22, 0.0, 1.60, 0.07],
        [-0.15, 0.28, 0.26, 0.24, 0.0, 0.44, 0.07],
    ]
)


def ifs_histogram(
    vp: Viewport,
    maps: np.ndarray = BARNSLEY,
    *,
    points: int = 1_000_000,
    seed: int = 1,
    chains: int = 4096,
    warmup: int = 24,
    token: CancelToken = NEVER,
) -> np.ndarray:
    """Chaos game: hit counts per pixel (H, W) int64.

    ``chains`` independent orbits advance in lock-step (vectorised); the first
    ``warmup`` steps of each are discarded so the orbits have reached the attractor.
    The result depends only on ``seed`` (reproducible).
    """
    if points < MIN_IFS_POINTS:
        raise FFError("ifs_points_min", min=MIN_IFS_POINTS)
    rng = np.random.default_rng(seed)
    probs = maps[:, 6] / maps[:, 6].sum()
    cum = np.cumsum(probs)
    steps = max(1, points // chains)
    x = rng.random(chains)
    y = rng.random(chains)
    hist = np.zeros(vp.width * vp.height, dtype=np.int64)
    A, B, C, D, E, F = (maps[:, i] for i in range(6))
    for s in range(warmup + steps):
        k = np.searchsorted(cum, rng.random(chains), side="right").clip(0, len(maps) - 1)
        x, y = A[k] * x + B[k] * y + E[k], C[k] * x + D[k] * y + F[k]
        if s >= warmup:
            px, py = vp.to_pixel(x, y)
            xi = np.floor(px).astype(np.int64)
            yi = np.floor(py).astype(np.int64)
            ok = (xi >= 0) & (xi < vp.width) & (yi >= 0) & (yi < vp.height)
            hist += np.bincount(yi[ok] * vp.width + xi[ok], minlength=hist.size)
        if s % _IFS_CHECK_EVERY == 0:
            token.check()
            token.progress(s / (warmup + steps))
    return hist.reshape(vp.height, vp.width)
