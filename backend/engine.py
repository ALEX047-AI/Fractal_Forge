"""Compatibility layer for the MVP API (``escape_counts`` / ``render_png``).

New code should use :mod:`backend.core` and :mod:`backend.render`.
"""

from __future__ import annotations

from io import BytesIO

import numpy as np
from PIL import Image

from .core.escape import escape_field
from .core.viewport import Viewport
from .errors import FFError
from .render.palettes import BY_ID, build_lut

PALETTES = ("ocean", "fire", "mono")
#: the MVP used the minimal escape radius of the quadratic map
_MVP_RADIUS = 2.0


def escape_counts(  # noqa: PLR0917 - frozen positional MVP signature
    model: str,
    width: int,
    height: int,
    center_x: float,
    center_y: float,
    span: float,
    max_iter: int,
    c_real: float = -0.7,
    c_imag: float = 0.27015,
) -> np.ndarray:
    """Integer escape iteration per pixel (``max_iter`` = bounded) for ``mandelbrot`` or ``julia``."""
    if model not in ("mandelbrot", "julia"):
        raise FFError("fractal_unknown", fractal=model)
    grid = Viewport(center_x, center_y, span, width, height).complex_grid()
    mu, inside = escape_field(model, grid, max_iter, _MVP_RADIUS, c_param=complex(c_real, c_imag), smooth=False)
    return np.where(inside, max_iter, np.nan_to_num(mu, nan=max_iter)).astype(np.int32)


def render_png(counts: np.ndarray, max_iter: int, palette: str) -> bytes:
    """Colour integer escape counts (``max_iter`` = interior) with a built-in palette."""
    if palette not in BY_ID:
        raise FFError("palette_unknown", palette=palette)
    lut = build_lut(BY_ID[palette]["stops"])
    t = np.sqrt(np.clip(counts.astype(float) / max(max_iter, 1), 0, 1))
    rgb = lut[(t * (len(lut) - 1)).astype(int)]
    rgb[counts >= max_iter] = 0
    out = BytesIO()
    Image.fromarray(rgb.astype(np.uint8), "RGB").save(out, format="PNG")
    return out.getvalue()


__all__ = ["PALETTES", "escape_counts", "render_png"]
