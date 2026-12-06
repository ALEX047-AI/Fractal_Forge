"""Lyapunov fractal (Markus–Lyapunov) of the logistic map.

For every point (a, b) of the plane and a periodic sequence S over {A, B}:

    r_n = a if S[n mod |S|] == 'A' else b
    x_{n+1} = r_n x_n (1 - x_n),  x_0 = 0.5
    lambda = (1/N) * sum log| r_n (1 - 2 x_n) |

Negative exponent: stable (periodic) behaviour, positive: chaos.
"""

from __future__ import annotations

import re

import numpy as np

from ..errors import FFError
from .cancel import NEVER, CancelToken

MAX_SEQUENCE = 32
#: transient steps discarded before the exponent is averaged
WARMUP = 50
#: floor of |r(1 - 2x)| so that a superstable step (derivative 0) gives a large negative, finite log
LOG_FLOOR = 1e-300
_SEQ = re.compile(rf"^[AB]{{1,{MAX_SEQUENCE}}}$")


def validate_sequence(sequence: str) -> str:
    """Upper-cased sequence over {A, B}; raises :class:`FFError` otherwise."""
    seq = sequence.upper()
    if not _SEQ.match(seq):
        raise FFError("lyapunov_sequence_invalid", max=MAX_SEQUENCE)
    return seq


def lyapunov_field(
    x: np.ndarray,
    y: np.ndarray,
    sequence: str = "AB",
    iterations: int = 200,
    *,
    warmup: int = WARMUP,
    token: CancelToken = NEVER,
) -> np.ndarray:
    """Lyapunov exponent at every point (a, b) = (x, y); NumPy reference of ``jit.lyapunov_jit``.

    Non-finite exponents (the logistic orbit diverged, |r| > 4) are returned as NaN.
    """
    seq = validate_sequence(sequence)
    a = x.astype(np.float64)
    b = y.astype(np.float64)
    xn = np.full(a.shape, 0.5)
    total = np.zeros(a.shape)
    L = len(seq)
    with np.errstate(all="ignore"):
        for n in range(warmup + iterations):
            r = a if seq[n % L] == "A" else b
            if n >= warmup:
                total += np.log(np.maximum(np.abs(r * (1.0 - 2.0 * xn)), LOG_FLOOR))
            xn = r * xn * (1.0 - xn)
            if n % 16 == 0:
                token.check()
    lam = total / iterations
    lam[~np.isfinite(lam)] = np.nan
    return lam
