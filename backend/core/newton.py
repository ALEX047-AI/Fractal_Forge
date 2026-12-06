"""Newton fractal for p(z) = z^n - 1 with optional relaxation.

    z_{k+1} = z_k - a * (z_k^n - 1) / (n z_k^{n-1})

The roots are the n-th roots of unity.  A pixel converges when the Newton step
is smaller than ``tol``; it is then assigned the index of the nearest root.
Pixels that do not converge within ``max_iter`` steps are reported as
``inside`` (non-convergent set).
"""

from __future__ import annotations

import numpy as np

from ..errors import FFError
from .cancel import NEVER, CancelToken

#: supported polynomial degrees d of z^d - 1
DEGREE_RANGE = (2, 12)
#: a converged orbit must end this close to a root to be assigned to its basin
ROOT_MATCH = 1e-3
#: Newton step size below which an orbit counts as converged
TOLERANCE = 1e-9


def roots_of_unity(n: int) -> np.ndarray:
    """The ``n`` roots of ``z^n = 1``; index k is the root at angle 2πk/n (the basin index)."""
    k = np.arange(n)
    return np.exp(2j * np.pi * k / n)


def newton_field(
    grid: np.ndarray,
    degree: int = 3,
    max_iter: int = 64,
    relaxation: complex = 1.0,
    *,
    tol: float = TOLERANCE,
    token: CancelToken = NEVER,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Relaxed Newton iteration on ``grid``; NumPy reference of ``jit.newton_jit``.

    Returns ``(smooth_iterations, root_index, not_converged)``.  The fractional
    part of the iteration count interpolates the last step size between 1 and
    ``tol`` on a log scale; non-converged pixels have NaN and root index -1.
    """
    if not (DEGREE_RANGE[0] <= degree <= DEGREE_RANGE[1]):
        raise FFError("newton_degree_range", lo=DEGREE_RANGE[0], hi=DEGREE_RANGE[1])
    shape = grid.shape
    z = grid.astype(np.complex128).ravel().copy()
    n = z.size
    idx = np.arange(n)
    iters = np.full(n, np.nan)
    root = np.full(n, -1, dtype=np.int16)
    roots = roots_of_unity(degree)
    a = complex(relaxation)
    tol2 = tol * tol
    with np.errstate(all="ignore"):
        for i in range(1, max_iter + 1):
            zn1 = z ** (degree - 1)
            step = a * (zn1 * z - 1.0) / (degree * zn1)
            z = z - step
            s2 = step.real**2 + step.imag**2
            bad = ~np.isfinite(s2)
            done = (s2 < tol2) | bad
            if done.any():
                ids = idx[done]
                zd = z[done]
                dist = np.abs(zd[:, None] - roots[None, :])
                best = np.argmin(dist, axis=1)
                ok = (dist[np.arange(best.size), best] < ROOT_MATCH) & ~bad[done]
                # smooth convergence speed: fractional part from last step size
                frac = np.clip(np.log(np.maximum(s2[done], 1e-300)) / np.log(tol2), 0, 1)
                iters[ids] = np.where(ok, i - frac, np.nan)
                root[ids] = np.where(ok, best, -1)
                keep = ~done
                idx = idx[keep]
                z = z[keep]
                if idx.size == 0:
                    break
            if i % 8 == 0:
                token.check()
    not_conv = root < 0
    return iters.reshape(shape), root.reshape(shape), not_conv.reshape(shape)
