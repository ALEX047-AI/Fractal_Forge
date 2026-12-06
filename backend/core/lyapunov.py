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

from .cancel import NEVER, CancelToken

_SEQ = re.compile(r"^[AB]{1,32}$")


def lyapunov_field(x: np.ndarray, y: np.ndarray, sequence: str = "AB", iterations: int = 200,
                   warmup: int = 50, token: CancelToken = NEVER) -> np.ndarray:
    seq = sequence.upper()
    if not _SEQ.match(seq):
        raise ValueError("Последовательность Ляпунова должна состоять из букв A и B (1–32 символа)")
    a = x.astype(np.float64)
    b = y.astype(np.float64)
    xn = np.full(a.shape, 0.5)
    total = np.zeros(a.shape)
    L = len(seq)
    with np.errstate(all="ignore"):
        for n in range(warmup + iterations):
            r = a if seq[n % L] == "A" else b
            if n >= warmup:
                total += np.log(np.maximum(np.abs(r * (1.0 - 2.0 * xn)), 1e-300))
            xn = r * xn * (1.0 - xn)
            if n % 16 == 0:
                token.check()
    lam = total / iterations
    lam[~np.isfinite(lam)] = np.nan
    return lam
