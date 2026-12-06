"""Mapping between raster pixels and the complex plane.

Convention (documented in docs/MATHEMATICS.md):
* ``span`` is the width of the visible region in complex units;
* the visible height is ``span * height / width`` (square pixels);
* pixel centres are sampled (``+0.5``);
* the imaginary axis points **up** (row 0 is the largest imaginary part);
* ``rotation`` (degrees) rotates the view counter-clockwise around the centre.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from ..errors import FFError

#: a pixel must span at least this many float64 ulps of the centre coordinate,
#: otherwise neighbouring pixels collapse onto the same value (visible blocks)
PRECISION_GUARD_ULPS = 64


@dataclass(frozen=True)
class Viewport:
    """A rectangular, optionally rotated window of the complex plane sampled on a pixel raster."""

    center_x: float
    center_y: float
    span: float
    width: int
    height: int
    rotation: float = 0.0

    def __post_init__(self) -> None:
        if self.width < 1 or self.height < 1:
            raise FFError("image_size_not_positive")
        if not (math.isfinite(self.span) and self.span > 0):
            raise FFError("span_invalid")
        if not (math.isfinite(self.center_x) and math.isfinite(self.center_y)):
            raise FFError("center_not_finite")
        if not math.isfinite(self.rotation):
            raise FFError("param_not_finite", name="rotation")

    @property
    def pixel_size(self) -> float:
        """Width of one (square) pixel in plane units."""
        return self.span / self.width

    def grid(self, row0: int = 0, row1: int | None = None) -> tuple[np.ndarray, np.ndarray]:
        """Return (x, y) float64 coordinate arrays for rows ``row0:row1``."""
        uu, vv = self.offsets(row0, row1)
        return self.center_x + uu, self.center_y + vv

    def offsets(self, row0: int = 0, row1: int | None = None) -> tuple[np.ndarray, np.ndarray]:
        """Pixel-centre offsets (u, v) from the view centre (rotated), rows ``row0:row1``.

        Used directly by the deep-zoom path, where the centre is kept in high precision.
        """
        row1 = self.height if row1 is None else row1
        px = self.pixel_size
        u = (np.arange(self.width, dtype=np.float64) + 0.5 - self.width / 2) * px
        v = (self.height / 2 - (np.arange(row0, row1, dtype=np.float64) + 0.5)) * px
        uu, vv = np.meshgrid(u, v)
        if self.rotation:
            a = math.radians(self.rotation)
            ca, sa = math.cos(a), math.sin(a)
            uu, vv = uu * ca - vv * sa, uu * sa + vv * ca
        return uu, vv

    def complex_grid(self, row0: int = 0, row1: int | None = None) -> np.ndarray:
        """Pixel centres of rows ``row0:row1`` as complex128 ``x + iy``."""
        x, y = self.grid(row0, row1)
        return x + 1j * y

    def to_complex(self, px: float, py: float) -> tuple[float, float]:
        """Map a (possibly fractional) pixel position to plane coordinates."""
        u = (px - self.width / 2) * self.pixel_size
        v = (self.height / 2 - py) * self.pixel_size
        if self.rotation:
            a = math.radians(self.rotation)
            u, v = u * math.cos(a) - v * math.sin(a), u * math.sin(a) + v * math.cos(a)
        return self.center_x + u, self.center_y + v

    def to_pixel(self, x: float, y: float) -> tuple[float, float]:
        """Inverse of :meth:`to_complex` (works on scalars and arrays)."""
        u, v = x - self.center_x, y - self.center_y
        if self.rotation:
            a = -math.radians(self.rotation)
            u, v = u * math.cos(a) - v * math.sin(a), u * math.sin(a) + v * math.cos(a)
        return u / self.pixel_size + self.width / 2, self.height / 2 - v / self.pixel_size

    def zoom_at(self, px: float, py: float, factor: float) -> Viewport:
        """Zoom by ``factor`` (>1 = closer) keeping the point under (px, py) fixed."""
        x, y = self.to_complex(px, py)
        span = self.span / factor
        nx = x - (x - self.center_x) / factor
        ny = y - (y - self.center_y) / factor
        return Viewport(nx, ny, span, self.width, self.height, self.rotation)

    def precision_ok(self) -> bool:
        """float64 resolves the pixel grid only while pixel_size >> eps * |center|."""
        scale = max(1.0, abs(self.center_x), abs(self.center_y))
        return self.pixel_size > scale * float(np.finfo(np.float64).eps) * PRECISION_GUARD_ULPS
