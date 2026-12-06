"""Optional Numba JIT kernels (CPU, multi-core).

The kernels implement exactly the same formulas as the NumPy reference code in
``escape.py``, ``newton.py`` and ``lyapunov.py``.  If Numba is not installed or
``FF_DISABLE_JIT=1`` is set, the engine silently uses the NumPy path; tests run
both paths and compare them.

Cancellation: kernels are called on bands of rows; the token is checked between
bands, so a cancelled request stops within one band.
"""

from __future__ import annotations

import math
import os

import numpy as np

from .escape import MAX_UNROLLED_POWER
from .lyapunov import LOG_FLOOR, WARMUP
from .newton import ROOT_MATCH, TOLERANCE

AVAILABLE = False
REASON = "disabled"

if os.environ.get("FF_DISABLE_JIT", "") not in ("1", "true", "yes"):
    try:
        import numba
        from numba import njit, prange

        AVAILABLE = True
        REASON = f"numba {numba.__version__}"
    except Exception as exc:  # pragma: no cover - depends on environment
        REASON = f"numba unavailable: {exc}"

#: family -> integer code of the escape kernel (codes 1, 4, 6 start the orbit at the pixel)
FAMILY_CODE = {
    "mandelbrot": 0,
    "julia": 1,
    "burningship": 2,
    "multibrot": 3,
    "multijulia": 4,
    "tricorn": 5,
    "phoenix": 6,
}

if AVAILABLE:

    @njit(cache=False, fastmath=False)
    def _cpow(x, y, p, ip):
        if ip > 0:
            zr, zi = x, y
            for _ in range(ip - 1):
                zr, zi = zr * x - zi * y, zr * y + zi * x
            return zr, zi
        r = math.sqrt(x * x + y * y)
        th = math.atan2(y, x) * p
        rp = r**p
        return rp * math.cos(th), rp * math.sin(th)

    @njit(parallel=True, cache=False, fastmath=False)
    def _escape_kernel(gx, gy, code, power, ip, cre, cim, pre, pim, max_iter, r2, log_r, log_p, smooth):  # noqa: PLR0917 - numba kernel
        n = gx.size
        mu = np.empty(n, dtype=np.float64)
        for k in prange(n):
            px = gx[k]
            py = gy[k]
            if code in (1, 4, 6):  # Julia-like: z0 = pixel, c fixed
                zx, zy, cx, cy = px, py, cre, cim
            else:
                zx, zy, cx, cy = 0.0, 0.0, px, py
            if code == 0 and ip == 2:
                xq = px - 0.25
                q = xq * xq + py * py
                if q * (q + xq) <= 0.25 * py * py or (px + 1.0) ** 2 + py * py <= 0.0625:
                    mu[k] = np.nan
                    continue
            ox, oy = 0.0, 0.0
            res = np.nan
            for i in range(1, max_iter + 1):
                if code == 2:
                    ax = abs(zx)
                    ay = abs(zy)
                    nx = ax * ax - ay * ay + cx
                    ny = 2.0 * ax * ay + cy
                elif code == 5:
                    nx = zx * zx - zy * zy + cx
                    ny = -2.0 * zx * zy + cy
                elif code == 6:
                    nx = zx * zx - zy * zy + cx + (pre * ox - pim * oy)
                    ny = 2.0 * zx * zy + cy + (pre * oy + pim * ox)
                    ox, oy = zx, zy
                elif ip == 2:
                    nx = zx * zx - zy * zy + cx
                    ny = 2.0 * zx * zy + cy
                else:
                    wx, wy = _cpow(zx, zy, power, ip)
                    nx = wx + cx
                    ny = wy + cy
                zx, zy = nx, ny
                m2 = zx * zx + zy * zy
                if not (m2 <= r2):
                    if smooth and m2 > 1.0 and math.isfinite(m2):
                        lz = 0.5 * math.log(m2)
                        nu = math.log(max(lz / log_r, 1e-300)) / log_p
                        v = i + 1 - nu
                        res = v if v > 0.0 else 0.0
                    else:
                        res = float(i)
                    break
            mu[k] = res
        return mu

    @njit(parallel=True, cache=False, fastmath=False)
    def _newton_kernel(gx, gy, degree, max_iter, ar, ai, tol2):  # noqa: PLR0917 - numba kernel
        n = gx.size
        it = np.full(n, np.nan)
        root = np.full(n, -1, dtype=np.int16)
        for k in prange(n):
            zx = gx[k]
            zy = gy[k]
            for i in range(1, max_iter + 1):
                # w = z^(d-1)
                wx, wy = 1.0, 0.0
                for _ in range(degree - 1):
                    wx, wy = wx * zx - wy * zy, wx * zy + wy * zx
                fx = wx * zx - wy * zy - 1.0
                fy = wx * zy + wy * zx
                dx = degree * wx
                dy = degree * wy
                den = dx * dx + dy * dy
                if den == 0.0 or not math.isfinite(den):
                    break
                qx = (fx * dx + fy * dy) / den
                qy = (fy * dx - fx * dy) / den
                sx = ar * qx - ai * qy
                sy = ar * qy + ai * qx
                zx -= sx
                zy -= sy
                s2 = sx * sx + sy * sy
                if not math.isfinite(s2):
                    break
                if s2 < tol2:
                    best = -1
                    bd = 1e300
                    for r in range(degree):
                        ang = 2.0 * math.pi * r / degree
                        ddx = zx - math.cos(ang)
                        ddy = zy - math.sin(ang)
                        d = math.sqrt(ddx * ddx + ddy * ddy)
                        if d < bd:
                            bd = d
                            best = r
                    if bd < ROOT_MATCH:
                        frac = math.log(max(s2, 1e-300)) / math.log(tol2)
                        frac = min(max(frac, 0.0), 1.0)
                        it[k] = i - frac
                        root[k] = best
                    break
        return it, root

    @njit(parallel=True, cache=False, fastmath=False)
    def _lyapunov_kernel(ga, gb, seq, iterations, warmup):
        n = ga.size
        out = np.empty(n)
        L = seq.size
        for k in prange(n):
            a = ga[k]
            b = gb[k]
            x = 0.5
            total = 0.0
            for m in range(warmup + iterations):
                r = a if seq[m % L] == 0 else b
                if m >= warmup:
                    v = abs(r * (1.0 - 2.0 * x))
                    total += math.log(v if v > LOG_FLOOR else LOG_FLOOR)
                x = r * x * (1.0 - x)
            lam = total / iterations
            out[k] = lam if math.isfinite(lam) else np.nan
        return out


def escape_jit(
    family: str,
    grid: np.ndarray,
    max_iter: int,
    escape_radius: float,
    *,
    power: float,
    c_param: complex,
    phoenix_p: complex,
    smooth: bool,
) -> tuple[np.ndarray, np.ndarray]:
    """Numba counterpart of ``escape.escape_field`` (same arguments, same ``(mu, inside)``)."""
    code = FAMILY_CODE[family]
    if family in ("mandelbrot", "julia") and power != 2:
        code = 3 if family == "mandelbrot" else 4
    degree = float(power) if code in (3, 4) else 2.0
    ip = int(degree) if degree.is_integer() and 1 <= degree <= MAX_UNROLLED_POWER else 0
    flat = grid.ravel()
    mu = _escape_kernel(
        np.ascontiguousarray(flat.real),
        np.ascontiguousarray(flat.imag),
        code,
        degree,
        ip,
        float(c_param.real),
        float(c_param.imag),
        float(phoenix_p.real),
        float(phoenix_p.imag),
        int(max_iter),
        float(escape_radius) ** 2,
        math.log(escape_radius),
        math.log(degree),
        bool(smooth),
    )
    mu = mu.reshape(grid.shape)
    return mu, np.isnan(mu)


def newton_jit(
    grid: np.ndarray, degree: int, max_iter: int, relaxation: complex, tol: float = TOLERANCE
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Numba counterpart of ``newton.newton_field``: ``(smooth_iterations, root_index, not_converged)``."""
    flat = grid.ravel()
    it, root = _newton_kernel(
        np.ascontiguousarray(flat.real),
        np.ascontiguousarray(flat.imag),
        int(degree),
        int(max_iter),
        float(relaxation.real),
        float(relaxation.imag),
        tol * tol,
    )
    return it.reshape(grid.shape), root.reshape(grid.shape), (root < 0).reshape(grid.shape)


def lyapunov_jit(a: np.ndarray, b: np.ndarray, sequence: str, iterations: int, warmup: int = WARMUP) -> np.ndarray:
    """Numba counterpart of ``lyapunov.lyapunov_field`` (the sequence must already be validated)."""
    seq = np.array([0 if ch == "A" else 1 for ch in sequence.upper()], dtype=np.int8)
    out = _lyapunov_kernel(
        np.ascontiguousarray(a.ravel(), dtype=np.float64),
        np.ascontiguousarray(b.ravel(), dtype=np.float64),
        seq,
        int(iterations),
        int(warmup),
    )
    return out.reshape(a.shape)


def warmup() -> None:
    """Compile every kernel specialisation once (several seconds on the first start)."""
    if not AVAILABLE:
        return
    g = (np.linspace(-2, 1, 16) + 1j * np.linspace(-1, 1, 16)).reshape(4, 4)
    for fam in FAMILY_CODE:
        escape_jit(fam, g, 8, 4.0, power=2.0, c_param=0j, phoenix_p=0j, smooth=True)
    for power in (2.5, 3.0):  # non-integer and integer power branches of _cpow
        escape_jit("multibrot", g, 8, 4.0, power=power, c_param=0j, phoenix_p=0j, smooth=True)
    newton_jit(g, 3, 8, 1 + 0j)
    lyapunov_jit(g.real + 3, g.imag + 3, "AB", 8, 2)
