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

from typing import Callable, Optional

import numpy as np

from .cancel import NEVER, CancelToken

StepFn = Callable[[np.ndarray, np.ndarray, Optional[np.ndarray]], tuple[np.ndarray, Optional[np.ndarray]]]


def _pow(z: np.ndarray, p: float) -> np.ndarray:
    if float(p).is_integer() and 1 <= p <= 16:
        k = int(p)
        out = z
        for _ in range(k - 1):
            out = out * z
        return out
    # principal branch, polar form
    r = np.abs(z)
    th = np.angle(z) * p
    rp = np.power(r, p)
    return rp * (np.cos(th) + 1j * np.sin(th))


def make_step(family: str, power: float = 2.0, phoenix_p: complex = 0j) -> tuple[StepFn, float, bool]:
    """Return (step, degree, needs_previous_z)."""
    if family in ("mandelbrot", "julia"):
        if power == 2:
            return (lambda z, c, zp: (z * z + c, None)), 2.0, False
        return (lambda z, c, zp: (_pow(z, power) + c, None)), float(power), False
    if family in ("multibrot", "multijulia"):
        return (lambda z, c, zp: (_pow(z, power) + c, None)), float(power), False
    if family == "burningship":
        def bs(z, c, zp):
            w = np.abs(z.real) + 1j * np.abs(z.imag)
            return w * w + c, None
        return bs, 2.0, False
    if family == "tricorn":
        def tc(z, c, zp):
            w = np.conj(z)
            return w * w + c, None
        return tc, 2.0, False
    if family == "phoenix":
        def ph(z, c, zp):
            return z * z + c + phoenix_p * zp, z
        return ph, 2.0, True
    raise ValueError(f"Неизвестное escape-time семейство: {family}")


def iterate(z0: np.ndarray, c: np.ndarray | complex, step: StepFn, max_iter: int,
            escape_radius: float, degree: float, smooth: bool = True,
            needs_prev: bool = False, token: CancelToken = NEVER,
            check_every: int = 8) -> tuple[np.ndarray, np.ndarray]:
    """Iterate a map over arbitrary-shaped arrays.

    Returns ``(mu, inside)`` with ``mu`` float64 (NaN where inside) and a boolean
    ``inside`` mask (orbit stayed bounded for ``max_iter`` steps).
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
                    mz = m2[esc]
                    finite = np.isfinite(mz) & (mz > 1.0)
                    val = np.full(ids.size, float(i))
                    lz = 0.5 * np.log(mz[finite])
                    nu = np.log(np.maximum(lz / log_r, 1e-300)) / log_p
                    val[finite] = i + 1 - nu
                    mu[ids] = np.maximum(val, 0.0)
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
            if i % check_every == 0:
                token.check()
    inside = np.zeros(n, dtype=bool)
    inside[idx] = True
    return mu.reshape(shape), inside.reshape(shape)


def mandelbrot_known_interior(c: np.ndarray) -> np.ndarray:
    """Exact membership test for the main cardioid and the period-2 bulb (p = 2)."""
    x, y = c.real, c.imag
    xq = x - 0.25
    q = xq * xq + y * y
    cardioid = q * (q + xq) <= 0.25 * y * y
    bulb = (x + 1.0) ** 2 + y * y <= 0.0625
    return cardioid | bulb


def escape_field(family: str, grid: np.ndarray, max_iter: int, escape_radius: float = 2.0,
                 power: float = 2.0, c_param: complex = 0j, phoenix_p: complex = 0j,
                 smooth: bool = True, token: CancelToken = NEVER) -> tuple[np.ndarray, np.ndarray]:
    """Compute ``(mu, inside)`` for one family on a complex grid."""
    step, degree, needs_prev = make_step(family, power, phoenix_p)
    julia_like = family in ("julia", "multijulia", "phoenix")
    if julia_like:
        return iterate(grid, complex(c_param), step, max_iter, escape_radius, degree,
                       smooth, needs_prev, token)
    z0 = np.zeros_like(grid)
    if family == "mandelbrot" and power == 2:
        known = mandelbrot_known_interior(grid)
        mu = np.full(grid.shape, np.nan)
        inside = known.copy()
        rest = ~known
        if rest.any():
            m, ins = iterate(z0[rest], grid[rest], step, max_iter, escape_radius, degree,
                             smooth, needs_prev, token)
            mu[rest] = m
            inside[rest] = ins
        return mu, inside
    return iterate(z0, grid, step, max_iter, escape_radius, degree, smooth, needs_prev, token)


def escape_counts(model: str, width: int, height: int, center_x: float, center_y: float,
                  span: float, max_iter: int, c_real: float = -0.7, c_imag: float = 0.27015) -> np.ndarray:
    """Legacy MVP helper: integer escape iteration, ``max_iter`` = bounded."""
    from .viewport import Viewport

    if model not in ("mandelbrot", "julia"):
        raise ValueError("Неизвестное семейство фракталов")
    vp = Viewport(center_x, center_y, span, width, height)
    grid = vp.complex_grid()
    if model == "julia":
        step, deg, _ = make_step("julia")
        mu, inside = iterate(grid, complex(c_real, c_imag), step, max_iter, 2.0, deg, smooth=False)
    else:
        step, deg, _ = make_step("mandelbrot")
        mu, inside = iterate(np.zeros_like(grid), grid, step, max_iter, 2.0, deg, smooth=False)
    counts = np.where(inside, max_iter, np.nan_to_num(mu, nan=max_iter)).astype(np.int32)
    return counts
