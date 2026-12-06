"""Compatibility layer for the MVP API (``escape_counts`` / ``render_png``).

New code should use :mod:`backend.core` and :mod:`backend.render`.
"""
from __future__ import annotations

from io import BytesIO

import numpy as np
from PIL import Image

from .core.escape import escape_counts
from .render.palettes import BY_ID, build_lut

PALETTES = ("ocean", "fire", "mono")


def render_png(counts: np.ndarray, max_iter: int, palette: str) -> bytes:
    """Colour integer escape counts (``max_iter`` = interior) with a built-in palette."""
    if palette not in BY_ID:
        raise ValueError(f"Неизвестная палитра: {palette}")
    lut = build_lut(BY_ID[palette]["stops"])
    t = np.sqrt(np.clip(counts.astype(float) / max(max_iter, 1), 0, 1))
    rgb = lut[(t * (len(lut) - 1)).astype(int)]
    rgb[counts >= max_iter] = 0
    out = BytesIO()
    Image.fromarray(rgb.astype(np.uint8), "RGB").save(out, format="PNG")
    return out.getvalue()


__all__ = ["escape_counts", "render_png", "PALETTES"]
