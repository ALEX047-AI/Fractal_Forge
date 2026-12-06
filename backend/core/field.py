"""Result of a fractal computation, independent of colouring."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any

import numpy as np

# Field kinds
ESCAPE = "escape"  # value = smooth (or integer) escape iteration; inside = bounded orbit
NEWTON = "newton"  # value = iterations to converge; extra = root index; inside = not converged
DENSITY = "density"  # value = log(1 + hits); inside = hit at least once (IFS / chaos game)
MASK = "mask"  # value = 0/1 or a gradient coordinate; inside = point of the set
LYAPUNOV = "lyapunov"  # value = Lyapunov exponent; inside = exponent >= 0 (chaotic)


@dataclass
class Field:
    """Raw result of one computation: ``value`` and ``inside`` are (H, W); ``kind`` says how to read them."""

    kind: str
    value: np.ndarray  # float32 (H, W)
    inside: np.ndarray  # bool (H, W)
    max_iter: int = 0
    extra: np.ndarray | None = None
    meta: dict[str, Any] = field(default_factory=dict)

    @property
    def shape(self) -> tuple[int, int]:
        return self.value.shape  # type: ignore[return-value]

    def nbytes(self) -> int:
        n = self.value.nbytes + self.inside.nbytes
        if self.extra is not None:
            n += self.extra.nbytes
        return n

    def boundary(self) -> np.ndarray:
        """Pixels of the set that touch the complement (4-neighbourhood)."""
        m = self.inside
        pad = np.pad(m, 1, constant_values=False)
        interior = pad[1:-1, 1:-1] & pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
        return m & ~interior
