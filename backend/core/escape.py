"""Vectorised escape-time iteration for complex quadratic-like maps.

Families: Mandelbrot, Julia, Burning Ship, Multibrot (also Julia variant),
Tricorn (Mandelbar), Phoenix.  Each pixel keeps iterating until
``|z| > escape_radius`` or ``max_iter`` is reached.  Only still-active pixels
are processed in every step (active-set compaction), so the cost is
proportional to the number of live orbits.

Smooth (continuous) iteration count for escaped points:

    mu = n + 1 - log( log|z_n| / log R ) / log p

where ``p`` is the degree of the map.  For points that never escape the value
is NaN and ``inside`` is True.
"""

from __future__ import annotations

from collections.abc import Callable

import numpy as np

from ..errors import FFError
from .cancel import NEVER, CancelToken

#: escape-time families whose orbit starts at the pixel (z0 = pixel, c fixed); the rest start at z0 = 0, c = pixel
JULIA_LIKE = ("julia", "multijulia", "phoenix")
#: integer powers up to this bound are computed by repeated multiplication (same order as the JIT kernel)
MAX_UNROLLED_POWER = 16
#: active orbits are compacted every step; the cancel token is checked every this many steps
CHECK_EVERY = 8

StepFn = Callable[[np.ndarray, np.ndarray, np.ndarray | None], tuple[np.ndarray, np.ndarray | None]]


def _pow(z: np.ndarray, p: float) -> np.ndarray:
    """``z**p``: repeated multiplication for small integer ``p``, principal branch otherwise."""
    if float(p).is_integer() and 1 <= p <= MAX_UNROLLED_POWER:
        out = z
        for _ in range(int(p) - 1):
            out = out * z
        return out
    r = np.abs(z)
    th = np.angle(z) * p
    rp = np.power(r, p)
    return rp * (np.cos(th) + 1j * np.sin(th))


def make_step(family: str, power: float = 2.0, phoenix_p: complex = 0j) -> tuple[StepFn, float, bool]:
    """Return ``(step, degree, needs_previous_z)`` for an escape-time family.

    ``step(z, c, z_prev) -> (z_next, z)``; the second item is only used by Phoenix,
    the one family with memory.  ``degree`` enters the smooth iteration count.
    """
    if family in ("mandelbrot", "julia", "multibrot", "multijulia"):
        if power == 2:
            return (lambda z, c, zp: (z * z + c, None)), 2.0, False
        return (lambda z, c, zp: (_pow(z, power) + c, None)), float(power), False
    if family == "burningship":

        def burning_ship(z: np.ndarray, c: np.ndarray, zp: np.ndarray | None) -> tuple[np.ndarray, None]:
            w = np.abs(z.real) + 1j * np.abs(z.imag)
            return w * w + c, None

        return burning_ship, 2.0, False
    if family == "tricorn":

        def tricorn(z: np.ndarray, c: np.ndarray, zp: np.ndarray | None) -> tuple[np.ndarray, None]:
            w = np.conj(z)
            return w * w + c, None

        return tricorn, 2.0, False
    if family == "phoenix":

        def phoenix(z: np.ndarray, c: np.ndarray, zp: np.ndarray | None) -> tuple[np.ndarray, np.ndarray]:
            return z * z + c + phoenix_p * zp, z

        return phoenix, 2.0, True
    raise FFError("escape_family_unknown", family=family)


def iterate(
    z0: np.ndarray,
    c: np.ndarray | complex,
    step: StepFn,
    max_iter: int,
    escape_radius: float,
    *,
    degree: float,
    smooth: bool = True,
    needs_prev: bool = False,
    token: CancelToken = NEVER,
) -> tuple[np.ndarray, np.ndarray]:
    """Iterate a map over arbitrary-shaped arrays until ``|z| > escape_radius``.

    Returns ``(mu, inside)``: ``mu`` float64 (NaN where inside; the smooth count
    of the module docstring when ``smooth`` and ``degree > 1``, else the integer
    escape step) and ``inside`` (orbit stayed bounded for ``max_iter`` steps).
    Overflow to inf/NaN counts as an escape at that step.
    """
    shape = z0.shape
    z = np.array(z0, dtype=np.complex128).ravel()
    n = z.size
    c_is_array = isinstance(c, np.ndarray)
    cc = np.array(c, dtype=np.complex128).ravel() if c_is_array else complex(c)
    zp = np.zeros_like(z) if needs_prev else None
    idx = np.arange(n)
    mu = np.full(n, np.nan, dtype=np.float64)
    r2 = float(escape_radius) ** 2
    log_r = np.log(float(escape_radius))
    log_p = np.log(degree) if degree > 1 else None
    with np.errstate(all="ignore"):
        for i in range(1, max_iter + 1):
            z, zp_new = step(z, cc, zp)
            if needs_prev:
                zp = zp_new
            m2 = z.real * z.real + z.imag * z.imag
            esc = ~(m2 <= r2)  # also catches NaN / inf
            if esc.any():
                ids = idx[esc]
                if smooth and log_p is not None:
                    mu[ids] = smooth_count(m2[esc], i, log_r, log_p)
                else:
                    mu[ids] = float(i)
                keep = ~esc
                idx = idx[keep]
                z = z[keep]
                if c_is_array:
                    cc = cc[keep]
                if needs_prev:
                    zp = zp[keep]
                if idx.size == 0:
                    break
            if i % CHECK_EVERY == 0:
                token.check()
    inside = np.zeros(n, dtype=bool)
    inside[idx] = True
    return mu.reshape(shape), inside.reshape(shape)


def smooth_count(m2: np.ndarray, i: int, log_r: float, log_p: float) -> np.ndarray:
    """``mu = i + 1 - log(log|z| / log R) / log p`` for escaped orbits, clamped at 0.

    Orbits that overflowed (|z|² = inf/NaN) keep the integer count ``i``; the
    1e-300 floor keeps the logarithm finite when |z| is just above R.
    """
    val = np.full(m2.size, float(i))
    finite = np.isfinite(m2) & (m2 > 1.0)
    lz = 0.5 * np.log(m2[finite])
    val[finite] = i + 1 - np.log(np.maximum(lz / log_r, 1e-300)) / log_p
    return np.maximum(val, 0.0)


def mandelbrot_known_interior(c: np.ndarray) -> np.ndarray:
    """Exact membership test for the main cardioid and the period-2 bulb (p = 2)."""
    x, y = c.real, c.imag
    xq = x - 0.25
    q = xq * xq + y * y
    cardioid = q * (q + xq) <= 0.25 * y * y
    bulb = (x + 1.0) ** 2 + y * y <= 0.0625
    return cardioid | bulb


def escape_field(
    family: str,
    grid: np.ndarray,
    max_iter: int,
    escape_radius: float = 2.0,
    *,
    power: float = 2.0,
    c_param: complex = 0j,
    phoenix_p: complex = 0j,
    smooth: bool = True,
    token: CancelToken = NEVER,
) -> tuple[np.ndarray, np.ndarray]:
    """NumPy reference ``(mu, inside)`` of one escape-time family on a complex grid.

    ``c_param`` is the Julia constant (Julia-like families), ``phoenix_p`` the
    Phoenix memory coefficient.  The quadratic Mandelbrot set skips the main
    cardioid and period-2 bulb, which are known to be bounded.
    """
    step, degree, needs_prev = make_step(family, power, phoenix_p)
    opts = {"degree": degree, "smooth": smooth, "needs_prev": needs_prev, "token": token}
    if family in JULIA_LIKE:
        return iterate(grid, complex(c_param), step, max_iter, escape_radius, **opts)
    z0 = np.zeros_like(grid)
    if family == "mandelbrot" and power == 2:
        known = mandelbrot_known_interior(grid)
        mu = np.full(grid.shape, np.nan)
        inside = known.copy()
        rest = ~known
        if rest.any():
            mu[rest], inside[rest] = iterate(z0[rest], grid[rest], step, max_iter, escape_radius, **opts)
        return mu, inside
    return iterate(z0, grid, step, max_iter, escape_radius, **opts)
