"""Deep zoom beyond float64 for Mandelbrot and Julia sets (perturbation theory).

One high-precision **reference orbit** Z_n is computed at the view centre with
exact fixed-point integer arithmetic (Python ints, ``bits`` fractional bits —
no external dependency).  Every pixel then iterates only its small deviation
δ_n = z_n − Z_n in float64:

    Mandelbrot:  δ_{n+1} = 2·Z_n·δ_n + δ_n² + δc,   δ_0 = 0,   δc = c − c_ref
    Julia:       δ_{n+1} = 2·Z_n·δ_n + δ_n²,        δ_0 = z_0 − Z_0

δc (the pixel offset from the centre) is of the order of the view width and is
exactly representable in float64 down to ~1e-290, while |Z_n| = O(1) are
rounded to float64 only *after* the exact computation.

Glitches (Pauldelbrot): when |Z_m + δ| < 1e-3·|Z_m| the deviation is no longer
small relative to the orbit and float64 deltas lose the information.  They are
**detected** with that criterion and **avoided** by rebasing (Zhuoran 2021):
whenever |Z_m + δ| < |δ| (which the Pauldelbrot condition implies), or the
reference orbit ends (escaped or exhausted), the pixel continues from the start
of the same reference: δ ← (Z_m + δ) − Z_0, m ← 0.  A single reference orbit
therefore suffices.  The escape test, the iteration count and the smooth value
μ = n + 1 − log(log|z_n| / log R) / log 2 are exactly those of escape.py.

Kernels: a Numba JIT kernel (parallel over pixels) and a NumPy reference that
iterates the still-active pixels vectorised (used with ``FF_DISABLE_JIT=1``).
"""
from __future__ import annotations

import math
import re
from decimal import Decimal, InvalidOperation, localcontext

import numpy as np

from . import jit
from .cancel import NEVER, CancelToken

HP_PATTERN = re.compile(r"^[+-]?(\d{1,7}(\.\d*)?|\.\d+)([eE][+-]?\d{1,4})?$")
HP_MAX_LEN = 1100
#: perturbation supports these families (quadratic maps)
FAMILIES = ("mandelbrot", "julia")
#: deepest view width accepted by the perturbation path (float64 deltas, see module doc)
MIN_SPAN = 1e-290
PAULDELBROT = 1e-3


def parse_hp(s: str) -> Decimal:
    """Validate and parse a decimal coordinate string (raises ValueError)."""
    if not isinstance(s, str) or len(s) > HP_MAX_LEN or not HP_PATTERN.match(s.strip()):
        raise ValueError("Координата высокой точности должна быть десятичным числом (например, -0.74364388703715870475)")
    try:
        d = Decimal(s.strip())
    except InvalidOperation as exc:  # pragma: no cover - regex already guards
        raise ValueError("Некорректная десятичная координата") from exc
    if not d.is_finite() or abs(d) > 1_000_000:
        raise ValueError("Координата высокой точности вне диапазона ±1e6")
    return d


def precision_bits(span: float, width: int) -> int:
    """Fractional bits for the reference orbit: pixel size + 64 guard bits."""
    pixel = span / max(width, 1)
    return int(math.ceil(-math.log2(pixel))) + 64 if pixel < 1 else 64


def digits_for(span: float, width: int) -> int:
    return int(math.ceil(precision_bits(span, width) * math.log10(2)))


def to_fixed(d: Decimal, bits: int) -> int:
    """Round ``d · 2^bits`` to the nearest integer exactly (Decimal → int)."""
    with localcontext() as ctx:
        ctx.prec = max(60, int(bits * 0.302) + len(str(abs(int(d)))) + 30)
        return int((d * (Decimal(2) ** bits)).to_integral_value())


def reference_orbit(cx: int, cy: int, zx: int, zy: int, bits: int, max_iter: int, bailout: float,
                    token: CancelToken = NEVER) -> np.ndarray:
    """Exact fixed-point orbit z ← z² + c (all values scaled by 2^bits).

    Returns complex128 Z_0..Z_N, stopping after the first point with |Z|² > bailout²
    (that point is included) or after ``max_iter`` steps.
    """
    one = 1 << bits
    lim = to_fixed(Decimal(repr(float(bailout) ** 2)), bits)
    out = np.empty(max_iter + 1, dtype=np.complex128)
    out[0] = complex(zx / one, zy / one)
    n = 1
    for i in range(1, max_iter + 1):
        x2 = (zx * zx) >> bits
        y2 = (zy * zy) >> bits
        xy = (zx * zy) >> (bits - 1)
        zx = x2 - y2 + cx
        zy = xy + cy
        out[i] = complex(zx / one, zy / one)
        n = i + 1
        if ((zx * zx + zy * zy) >> bits) > lim:
            break
        if i % 4096 == 0:
            token.check()
    return out[:n]


if jit.AVAILABLE:
    from numba import njit, prange

    @njit(parallel=True, cache=False, fastmath=False)
    def _perturb_kernel(dcx, dcy, dzx, dzy, zr, zi, is_julia, max_iter, r2, log_r, smooth, rebase):
        n = dcx.size
        nref = zr.size
        mu = np.empty(n, dtype=np.float64)
        glitch = np.zeros(n, dtype=np.int32)
        rebases = np.zeros(n, dtype=np.int32)
        log2 = math.log(2.0)
        for k in prange(n):
            dx = dzx[k]
            dy = dzy[k]
            cx = dcx[k]
            cy = dcy[k]
            m = 0
            res = np.nan
            for i in range(1, max_iter + 1):
                ax = zr[m]
                ay = zi[m]
                # δ' = 2Zδ + δ² (+ δc)
                nx = 2.0 * (ax * dx - ay * dy) + (dx * dx - dy * dy)
                ny = 2.0 * (ax * dy + ay * dx) + 2.0 * dx * dy
                if not is_julia:
                    nx += cx
                    ny += cy
                dx = nx
                dy = ny
                m += 1
                fx = zr[m] + dx
                fy = zi[m] + dy
                m2 = fx * fx + fy * fy
                if not (m2 <= r2):
                    if smooth and m2 > 1.0 and math.isfinite(m2):
                        lz = 0.5 * math.log(m2)
                        nu = math.log(max(lz / log_r, 1e-300)) / log2
                        v = i + 1 - nu
                        res = v if v > 0.0 else 0.0
                    else:
                        res = float(i)
                    break
                zm2 = zr[m] * zr[m] + zi[m] * zi[m]
                if m2 < PAULDELBROT * PAULDELBROT * zm2:
                    glitch[k] += 1
                if rebase:
                    ex = fx - zr[0]
                    ey = fy - zi[0]
                    if ex * ex + ey * ey < dx * dx + dy * dy or (m == nref - 1 and i < max_iter):
                        dx = ex
                        dy = ey
                        m = 0
                        rebases[k] += 1
                elif m == nref - 1 and i < max_iter:
                    # without rebasing the orbit cannot continue past the reference
                    res = np.nan
                    glitch[k] += 1
                    break
            mu[k] = res
        return mu, glitch, rebases


def _perturb_numpy(dcx, dcy, dzx, dzy, zr, zi, is_julia, max_iter, r2, log_r, smooth, rebase, token):
    n = dcx.size
    nref = zr.size
    mu = np.full(n, np.nan)
    glitch = np.zeros(n, dtype=np.int32)
    rebases = np.zeros(n, dtype=np.int32)
    idx = np.arange(n)
    dx, dy, cx, cy = dzx.copy(), dzy.copy(), dcx.copy(), dcy.copy()
    m = np.zeros(n, dtype=np.int64)
    log2 = math.log(2.0)
    with np.errstate(all="ignore"):
        for i in range(1, max_iter + 1):
            ax = zr[m]
            ay = zi[m]
            nx = 2.0 * (ax * dx - ay * dy) + (dx * dx - dy * dy)
            ny = 2.0 * (ax * dy + ay * dx) + 2.0 * dx * dy
            if not is_julia:
                nx = nx + cx
                ny = ny + cy
            dx, dy = nx, ny
            m = m + 1
            fx = zr[m] + dx
            fy = zi[m] + dy
            m2 = fx * fx + fy * fy
            esc = ~(m2 <= r2)
            zm2 = zr[m] * zr[m] + zi[m] * zi[m]
            glitch[idx[~esc & (m2 < PAULDELBROT * PAULDELBROT * zm2)]] += 1
            stop = esc.copy()
            if esc.any():
                mz = m2[esc]
                val = np.full(mz.size, float(i))
                if smooth:
                    fin = np.isfinite(mz) & (mz > 1.0)
                    lz = 0.5 * np.log(mz[fin])
                    nu = np.log(np.maximum(lz / log_r, 1e-300)) / log2
                    val[fin] = np.maximum(i + 1 - nu, 0.0)
                mu[idx[esc]] = val
            if rebase:
                ex = fx - zr[0]
                ey = fy - zi[0]
                rb = ~esc & ((ex * ex + ey * ey < dx * dx + dy * dy) | ((m == nref - 1) & (i < max_iter)))
                if rb.any():
                    dx = np.where(rb, ex, dx)
                    dy = np.where(rb, ey, dy)
                    m = np.where(rb, 0, m)
                    rebases[idx[rb]] += 1
            else:
                end = ~esc & (m == nref - 1) & (i < max_iter)
                glitch[idx[end]] += 1
                stop |= end
            if stop.any():
                keep = ~stop
                idx, dx, dy, cx, cy, m = idx[keep], dx[keep], dy[keep], cx[keep], cy[keep], m[keep]
                if idx.size == 0:
                    break
            if i % 16 == 0:
                token.check()
    return mu, glitch, rebases


def perturbation_field(family: str, cx_hp: Decimal, cy_hp: Decimal, du: np.ndarray, dv: np.ndarray,
                       max_iter: int, escape_radius: float, smooth: bool = True, c_param: complex = 0j,
                       span: float = 1.0, width: int = 1, token: CancelToken = NEVER, use_fast: bool = True,
                       rebase: bool = True, reference: tuple[np.ndarray, int] | None = None):
    """Escape field from per-pixel offsets (du, dv) relative to the exact centre.

    Returns ``(mu, inside, info)`` with the same conventions as ``escape_field``.
    ``reference`` lets callers (bands of one image) reuse a computed orbit.
    """
    if family not in FAMILIES:
        raise ValueError("Глубокий зум (perturbation) доступен для Мандельброта и Жюлиа")
    is_julia = family == "julia"
    ref, bits = reference if reference is not None else compute_reference(
        family, cx_hp, cy_hp, max_iter, escape_radius, c_param, span, width, token)
    zr = np.ascontiguousarray(ref.real)
    zi = np.ascontiguousarray(ref.imag)
    shape = du.shape
    du = np.ascontiguousarray(du.ravel(), dtype=np.float64)
    dv = np.ascontiguousarray(dv.ravel(), dtype=np.float64)
    zeros = np.zeros_like(du)
    if is_julia:
        dcx, dcy, dzx, dzy = zeros, zeros, du, dv
    else:
        dcx, dcy, dzx, dzy = du, dv, zeros, zeros
    r2 = float(escape_radius) ** 2
    log_r = math.log(escape_radius)
    if jit.AVAILABLE and use_fast:
        mu, glitch, rebases = _perturb_kernel(dcx, dcy, dzx, dzy, zr, zi, is_julia, int(max_iter), r2, log_r,
                                              bool(smooth), bool(rebase))
    else:
        mu, glitch, rebases = _perturb_numpy(dcx, dcy, dzx, dzy, zr, zi, is_julia, int(max_iter), r2, log_r,
                                             bool(smooth), bool(rebase), token)
    mu = mu.reshape(shape)
    info = {"reference_length": int(ref.size), "bits": int(bits), "digits": int(math.ceil(bits * math.log10(2))),
            "glitches_detected": int((glitch > 0).sum()), "rebased_pixels": int((rebases > 0).sum()),
            "rebases": int(rebases.sum())}
    return mu, np.isnan(mu), info


def compute_reference(family: str, cx_hp: Decimal, cy_hp: Decimal, max_iter: int, escape_radius: float,
                      c_param: complex, span: float, width: int, token: CancelToken = NEVER) -> tuple[np.ndarray, int]:
    bits = precision_bits(span, width)
    bail = max(escape_radius, 2.0) * 8
    if family == "julia":
        ref = reference_orbit(to_fixed(Decimal(repr(c_param.real)), bits), to_fixed(Decimal(repr(c_param.imag)), bits),
                              to_fixed(cx_hp, bits), to_fixed(cy_hp, bits), bits, max_iter, bail, token)
    else:
        ref = reference_orbit(to_fixed(cx_hp, bits), to_fixed(cy_hp, bits), 0, 0, bits, max_iter, bail, token)
    return ref, bits


def direct_hp_escape(family: str, x: Decimal, y: Decimal, max_iter: int, escape_radius: float, bits: int,
                     c_param: complex = 0j) -> int:
    """Escape iteration (0 = bounded) by direct fixed-point iteration — slow; for validation only."""
    if family == "julia":
        zx, zy = to_fixed(x, bits), to_fixed(y, bits)
        cx, cy = to_fixed(Decimal(repr(c_param.real)), bits), to_fixed(Decimal(repr(c_param.imag)), bits)
    else:
        zx = zy = 0
        cx, cy = to_fixed(x, bits), to_fixed(y, bits)
    lim = to_fixed(Decimal(repr(float(escape_radius) ** 2)), bits)
    for i in range(1, max_iter + 1):
        x2 = (zx * zx) >> bits
        y2 = (zy * zy) >> bits
        xy = (zx * zy) >> (bits - 1)
        zx = x2 - y2 + cx
        zy = xy + cy
        if ((zx * zx + zy * zy) >> bits) > lim:
            return i
    return 0
