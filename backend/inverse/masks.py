"""Binary masks for Inverse Fractal Design.

A *mask* is a boolean array (H, W); ``True`` means "inside the structure".
Masks travel through the API as greyscale PNG data URLs (value > 127 → inside).
Masks are always aligned with a viewport (``center_x, center_y, span, rotation``),
so a pixel of the target corresponds to one point of the complex plane.
"""

from __future__ import annotations

import base64
import binascii
import io
from typing import Any

import numpy as np
from PIL import Image, UnidentifiedImageError

from ..config import LIMITS
from ..core import registry
from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams, compute_field
from ..errors import FFError

MAX_MASK_SIDE = 512
_PREFIX = "data:image/png;base64,"

# diff map colours (see docs/INVERSE_API_CONTRACT.md)
C_BOTH = (34, 211, 238)  # cyan    — target and candidate
C_MISSING = (217, 70, 239)  # magenta — target only
C_EXTRA = (245, 158, 11)  # amber   — candidate only
C_NONE = (11, 13, 18)  # graphite


class MaskError(FFError):
    """Invalid mask or image input (HTTP 422); ``code`` is a key of backend/messages/science.py."""


def encode_mask(mask: np.ndarray) -> str:
    im = Image.fromarray(np.where(mask, 255, 0).astype(np.uint8), "L")
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return _PREFIX + base64.b64encode(buf.getvalue()).decode("ascii")


def encode_rgb(rgb: np.ndarray) -> str:
    buf = io.BytesIO()
    Image.fromarray(rgb.astype(np.uint8), "RGB").save(buf, "PNG", optimize=True)
    return _PREFIX + base64.b64encode(buf.getvalue()).decode("ascii")


def _open_image(raw: bytes) -> Image.Image:
    if len(raw) > LIMITS.max_upload_bytes:
        raise MaskError("inv_image_too_large")
    try:
        Image.MAX_IMAGE_PIXELS = LIMITS.max_upload_pixels
        im = Image.open(io.BytesIO(raw))
        if im.width * im.height > LIMITS.max_upload_pixels:
            raise MaskError("inv_image_too_many_pixels")
        im.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise MaskError("inv_image_unreadable") from exc
    return im


def decode_mask(data: str | None, size: tuple[int, int] | None = None) -> np.ndarray | None:
    """Data URL (or bare base64) → bool mask; optionally resized (nearest) to ``size`` = (w, h)."""
    if data is None or data == "":
        return None
    if not isinstance(data, str):
        raise MaskError("inv_mask_not_string")
    payload = data.split(",", 1)[1] if data.startswith("data:") else data
    try:
        raw = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise MaskError("inv_mask_bad_base64") from exc
    im = _open_image(raw)
    if im.width > MAX_MASK_SIDE or im.height > MAX_MASK_SIDE:
        raise MaskError("inv_mask_too_large", max=MAX_MASK_SIDE)
    if im.width < 8 or im.height < 8:
        raise MaskError("inv_mask_too_small")
    if "A" in im.getbands():  # transparent pixels count as "outside"
        bg = Image.new("RGBA", im.size, (0, 0, 0, 255))
        im = Image.alpha_composite(bg, im.convert("RGBA"))
    g = im.convert("L")
    if size is not None and g.size != size:
        g = g.resize(size, Image.NEAREST)
    return np.asarray(g) > 127


def resize_mask(mask: np.ndarray, w: int, h: int) -> np.ndarray:
    if mask.shape == (h, w):
        return mask
    im = Image.fromarray(np.where(mask, 255, 0).astype(np.uint8), "L")
    # box filter then threshold: majority vote when shrinking, nearest when enlarging
    return np.asarray(im.resize((w, h), Image.BOX if w < mask.shape[1] else Image.NEAREST)) > 127


def params_mask(
    p: FractalParams, width: int, height: int, token: CancelToken = NEVER, use_fast: bool = True
) -> np.ndarray:
    """Mask of a mathematical fractal: bounded orbits / set points inside the viewport."""
    kind = registry.kind_of(p.fractal)
    if kind not in ("escape", "mask"):
        raise MaskError("inv_mask_family")
    return compute_field(p, width, height, token, use_fast=use_fast).inside


def mask_from_params(params: dict[str, Any], width: int, height: int) -> np.ndarray:
    if not (8 <= width <= MAX_MASK_SIDE and 8 <= height <= MAX_MASK_SIDE):
        raise MaskError("inv_mask_size", max=MAX_MASK_SIDE)
    return params_mask(FractalParams.from_dict(params), width, height)


def otsu_threshold(gray: np.ndarray) -> float:
    """Otsu threshold on [0, 1] grey values; midpoint of the optimal plateau."""
    hist, edges = np.histogram(gray, bins=256, range=(0.0, 1.0))
    w = hist.astype(np.float64)
    total = w.sum()
    if total == 0:
        return 0.5
    centers = (edges[:-1] + edges[1:]) / 2
    w0 = np.cumsum(w)
    w1 = total - w0
    m0 = np.cumsum(w * centers)
    mt = m0[-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        between = (mt * w0 / total - m0) ** 2 / (w0 * w1 / total)
    between = np.nan_to_num(between, nan=-1.0)
    best = between.max()
    idx = np.flatnonzero(between >= best - 1e-12 * max(best, 1.0))
    return float((edges[idx[0] + 1] + edges[idx[-1] + 1]) / 2)


def mask_from_image(  # noqa: PLR0917 - positional signature used by the API layer
    raw: bytes, width: int, height: int, mode: str = "otsu", threshold: float = 0.5, invert: bool = False
) -> tuple[np.ndarray, float]:
    """Uploaded picture → mask of ``width×height`` (letter-boxed, background = outside).

    Without ``invert`` dark pixels are *inside* (a black fractal on white paper),
    which is the usual appearance of printed fractal silhouettes.
    """
    if not (8 <= width <= MAX_MASK_SIDE and 8 <= height <= MAX_MASK_SIDE):
        raise MaskError("inv_mask_size", max=MAX_MASK_SIDE)
    if mode not in ("otsu", "threshold"):
        raise MaskError("inv_mask_mode")
    if not (0.0 <= threshold <= 1.0):
        raise MaskError("inv_mask_threshold")
    im = _open_image(raw)
    if "A" in im.getbands():
        bg = Image.new("RGBA", im.size, (255, 255, 255, 255))
        im = Image.alpha_composite(bg, im.convert("RGBA"))
    g = im.convert("L")
    scale = min(width / g.width, height / g.height)
    nw, nh = max(1, round(g.width * scale)), max(1, round(g.height * scale))
    g = g.resize((nw, nh), Image.LANCZOS)
    canvas = Image.new("L", (width, height), 255)
    canvas.paste(g, ((width - nw) // 2, (height - nh) // 2))
    gray = np.asarray(canvas, dtype=np.float64) / 255.0
    thr = otsu_threshold(gray) if mode == "otsu" else float(threshold)
    mask = gray < thr
    if invert:
        mask = ~mask
    return mask, thr


def diff_image(
    target: np.ndarray, cand: np.ndarray, roi: np.ndarray | None = None, protected: np.ndarray | None = None
) -> np.ndarray:
    """RGB difference map: cyan both, magenta missing, amber extra, ROI tinted, protected outlined."""
    rgb = np.empty((*target.shape, 3), np.float32)
    rgb[...] = C_NONE
    rgb[target & cand] = C_BOTH
    rgb[target & ~cand] = C_MISSING
    rgb[~target & cand] = C_EXTRA
    if roi is not None and roi.any():
        rgb[roi] = rgb[roi] * 0.75 + np.array([139, 92, 246], np.float32) * 0.25  # violet tint
    if protected is not None and protected.any():
        pad = np.pad(protected, 1, constant_values=False)
        inner = pad[1:-1, 1:-1] & pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
        rgb[protected & ~inner] = (255, 255, 255)
    return np.clip(rgb, 0, 255).astype(np.uint8)
