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

from ..errors import FFError
from . import jit
from .cancel import NEVER, CancelToken

HP_PATTERN = re.compile(r"^[+-]?(\d{1,7}(\.\d*)?|\.\d+)([eE][+-]?\d{1,4})?$")
HP_MAX_LEN = 1100
#: largest accepted |coordinate| of a high-precision centre
HP_MAX_ABS = 1_000_000
#: perturbation supports these families (quadratic maps)
FAMILIES = ("mandelbrot", "julia")
#: deepest view width accepted by the perturbation path (float64 deltas, see module doc)
MIN_SPAN = 1e-290
#: Pauldelbrot glitch criterion |Z_m + δ| < PAULDELBROT · |Z_m|
PAULDELBROT = 1e-3
#: fractional bits kept beyond the pixel size in the fixed-point reference orbit
GUARD_BITS = 64
#: the reference orbit runs to this multiple of the escape radius, so pixels escaping
#: shortly after the centre still find reference points (rebasing handles the rest)
REFERENCE_BAILOUT_FACTOR = 8.0
#: token check interval of the (slow, pure Python) reference orbit
_REFERENCE_CHECK_EVERY = 4096


def parse_hp(s: str) -> Decimal:
    """Validate and parse a decimal coordinate string; raises :class:`FFError`."""
    if not isinstance(s, str) or len(s) > HP_MAX_LEN or not HP_PATTERN.match(s.strip()):
        raise FFError("hp_invalid")
    try:
        d = Decimal(s.strip())
    except InvalidOperation as exc:  # pragma: no cover - the regex already guards
        raise FFError("hp_invalid") from exc
    if not d.is_finite() or abs(d) > HP_MAX_ABS:
        raise FFError("hp_out_of_range", max=HP_MAX_ABS)
    return d


def precision_bits(span: float, width: int) -> int:
    """Fractional bits for the reference orbit: pixel size + ``GUARD_BITS`` guard bits."""
    pixel = span / max(width, 1)
    return math.ceil(-math.log2(pixel)) + GUARD_BITS if pixel < 1 else GUARD_BITS


def to_fixed(d: Decimal, bits: int) -> int:
    """Round ``d · 2^bits`` to the nearest integer exactly (Decimal → int)."""
    with localcontext() as ctx:
        # 2^bits has bits·log10(2) ≈ 0.302·bits digits; add the integer part and a safety margin
        ctx.prec = max(60, int(bits * 0.302) + len(str(abs(int(d)))) + 30)
        return int((d * (Decimal(2) ** bits)).to_integral_value())


def _square_add(zx: int, zy: int, cx: int, cy: int, bits: int) -> tuple[int, int]:
    """One exact step z ← z² + c on fixed-point integers scaled by 2^bits."""
    x2 = (zx * zx) >> bits
    y2 = (zy * zy) >> bits
    xy = (zx * zy) >> (bits - 1)  # 2·x·y
    return x2 - y2 + cx, xy + cy


def reference_orbit(
    c: tuple[int, int], z0: tuple[int, int], bits: int, max_iter: int, bailout: float, *, token: CancelToken = NEVER
) -> np.ndarray:
    """Exact fixed-point orbit z ← z² + c (all values scaled by 2^bits).

    Returns complex128 Z_0..Z_N, stopping after the first point with |Z|² > bailout²
    (that point is included) or after ``max_iter`` steps.
    """
    cx, cy = c
    zx, zy = z0
    one = 1 << bits
    lim = to_fixed(Decimal(repr(float(bailout) ** 2)), bits)
    out = np.empty(max_iter + 1, dtype=np.complex128)
    out[0] = complex(zx / one, zy / one)
    n = 1
    for i in range(1, max_iter + 1):
        zx, zy = _square_add(zx, zy, cx, cy, bits)
        out[i] = complex(zx / one, zy / one)
        n = i + 1
        if ((zx * zx + zy * zy) >> bits) > lim:
            break
        if i % _REFERENCE_CHECK_EVERY == 0:
            token.check()
    return out[:n]


if jit.AVAILABLE:
    from numba import njit, prange

    @njit(parallel=True, cache=False, fastmath=False)
    def _perturb_kernel(dcx, dcy, dzx, dzy, zr, zi, is_julia, max_iter, r2, log_r, smooth, rebase):  # noqa: PLR0917 - numba kernel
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


def _perturb_numpy(dcx, dcy, dzx, dzy, zr, zi, is_julia, max_iter, r2, log_r, smooth, rebase, token):  # noqa: PLR0917 - mirrors _perturb_kernel
    """NumPy reference of ``_perturb_kernel``: iterates the still-active pixels vectorised."""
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


def perturbation_field(
    family: str,
    du: np.ndarray,
    dv: np.ndarray,
    max_iter: int,
    escape_radius: float,
    *,
    reference: tuple[np.ndarray, int],
    smooth: bool = True,
    token: CancelToken = NEVER,
    use_fast: bool = True,
    rebase: bool = True,
) -> tuple[np.ndarray, np.ndarray, dict[str, int]]:
    """Escape field from per-pixel offsets (du, dv) relative to the exact centre.

    ``reference`` is ``(orbit, bits)`` from :func:`compute_reference` (one orbit
    serves all bands of an image).  Returns ``(mu, inside, info)`` with the same
    conventions as ``escape_field``; ``info`` counts glitches and rebases.
    """
    if family not in FAMILIES:
        raise FFError("deep_zoom_family")
    is_julia = family == "julia"
    ref, bits = reference
    zr = np.ascontiguousarray(ref.real)
    zi = np.ascontiguousarray(ref.imag)
    shape = du.shape
    du = np.ascontiguousarray(du.ravel(), dtype=np.float64)
    dv = np.ascontiguousarray(dv.ravel(), dtype=np.float64)
    zeros = np.zeros_like(du)
    # Mandelbrot: the pixel offset perturbs c (δ_0 = 0); Julia: it perturbs z_0 (δc = 0)
    if is_julia:
        dcx, dcy, dzx, dzy = zeros, zeros, du, dv
    else:
        dcx, dcy, dzx, dzy = du, dv, zeros, zeros
    args = (dcx, dcy, dzx, dzy, zr, zi, is_julia, int(max_iter), float(escape_radius) ** 2, math.log(escape_radius))
    if jit.AVAILABLE and use_fast:
        mu, glitch, rebases = _perturb_kernel(*args, bool(smooth), bool(rebase))
    else:
        mu, glitch, rebases = _perturb_numpy(*args, bool(smooth), bool(rebase), token)
    mu = mu.reshape(shape)
    info = {
        "reference_length": int(ref.size),
        "bits": int(bits),
        "digits": math.ceil(bits * math.log10(2)),
        "glitches_detected": int((glitch > 0).sum()),
        "rebased_pixels": int((rebases > 0).sum()),
        "rebases": int(rebases.sum()),
    }
    return mu, np.isnan(mu), info


def _fixed_complex(v: complex, bits: int) -> tuple[int, int]:
    return to_fixed(Decimal(repr(v.real)), bits), to_fixed(Decimal(repr(v.imag)), bits)


def compute_reference(
    family: str,
    cx_hp: Decimal,
    cy_hp: Decimal,
    max_iter: int,
    escape_radius: float,
    *,
    c_param: complex = 0j,
    span: float,
    width: int,
    token: CancelToken = NEVER,
) -> tuple[np.ndarray, int]:
    """Reference orbit at the exact centre, with enough bits to resolve ``span / width``.

    Returns ``(orbit, bits)`` for :func:`perturbation_field`.  For Julia sets the
    centre is z_0 and ``c_param`` the constant; for Mandelbrot the centre is c.
    """
    bits = precision_bits(span, width)
    bail = max(escape_radius, 2.0) * REFERENCE_BAILOUT_FACTOR
    centre = (to_fixed(cx_hp, bits), to_fixed(cy_hp, bits))
    if family == "julia":
        ref = reference_orbit(_fixed_complex(c_param, bits), centre, bits, max_iter, bail, token=token)
    else:
        ref = reference_orbit(centre, (0, 0), bits, max_iter, bail, token=token)
    return ref, bits


def direct_hp_escape(
    family: str, x: Decimal, y: Decimal, max_iter: int, escape_radius: float, *, bits: int, c_param: complex = 0j
) -> int:
    """Escape iteration (0 = bounded) by direct fixed-point iteration — slow; for validation only."""
    if family == "julia":
        zx, zy = to_fixed(x, bits), to_fixed(y, bits)
        cx, cy = _fixed_complex(c_param, bits)
    else:
        zx = zy = 0
        cx, cy = to_fixed(x, bits), to_fixed(y, bits)
    lim = to_fixed(Decimal(repr(float(escape_radius) ** 2)), bits)
    for i in range(1, max_iter + 1):
        zx, zy = _square_add(zx, zy, cx, cy, bits)
        if ((zx * zx + zy * zy) >> bits) > lim:
            return i
    return 0
