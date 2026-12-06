"""Render pipeline: compute (with cache) -> colourise -> encode.

* An LRU cache keyed by the *mathematical* parameters keeps recent fields, so
  palette edits re-colour instantly without recomputing the fractal.
* High-resolution exports are computed in horizontal tiles to bound memory.
"""
from __future__ import annotations

import io
import json
import threading
import time
from collections import OrderedDict
from typing import Any

import numpy as np
from PIL import Image, PngImagePlugin

from .. import ENGINE_VERSION, __version__
from ..config import LIMITS
from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams, compute_field
from ..core.field import DENSITY, Field
from .colorize import ColorParams, colorize, downsample


class FieldCache:
    def __init__(self, max_bytes: int) -> None:
        self.max_bytes = max_bytes
        self._d: "OrderedDict[str, Field]" = OrderedDict()
        self._bytes = 0
        self._lock = threading.Lock()
        self.hits = 0
        self.misses = 0

    def get(self, key: str) -> Field | None:
        with self._lock:
            f = self._d.get(key)
            if f is not None:
                self._d.move_to_end(key)
                self.hits += 1
            else:
                self.misses += 1
            return f

    def put(self, key: str, f: Field) -> None:
        size = f.nbytes()
        if size > self.max_bytes // 2:
            return
        with self._lock:
            if key in self._d:
                return
            self._d[key] = f
            self._bytes += size
            while self._bytes > self.max_bytes and self._d:
                _, old = self._d.popitem(last=False)
                self._bytes -= old.nbytes()

    def clear(self) -> None:
        with self._lock:
            self._d.clear()
            self._bytes = 0


CACHE = FieldCache(LIMITS.cache_bytes)


def check_budget(p: FractalParams, width: int, height: int, supersample: int, export: bool = False) -> None:
    if width < 8 or height < 8:
        raise ValueError("Минимальный размер изображения 8×8")
    if width > LIMITS.max_side or height > LIMITS.max_side:
        raise ValueError(f"Максимальная сторона изображения {LIMITS.max_side} px")
    if not (1 <= supersample <= LIMITS.max_supersample):
        raise ValueError(f"Сглаживание (supersample) должно быть 1–{LIMITS.max_supersample}")
    px = width * height * supersample * supersample
    limit = LIMITS.max_export_pixels if export else LIMITS.max_render_pixels
    if px > limit:
        raise ValueError(f"Слишком большое изображение: {px} пикселей (лимит {limit})")
    if not export and px * max(p.max_iter, 1) > LIMITS.max_work * 4 and p.fractal not in ("fern",):
        raise ValueError("Слишком большой объём вычислений: уменьшите разрешение или число итераций")


def get_field(p: FractalParams, width: int, height: int, token: CancelToken = NEVER,
              use_cache: bool = True) -> tuple[Field, bool]:
    key = p.math_key(width, height)
    if use_cache:
        f = CACHE.get(key)
        if f is not None:
            return f, True
    f = compute_field(p, width, height, token)
    if use_cache:
        CACHE.put(key, f)
    return f, False


def render_rgb(p: FractalParams, cp: ColorParams, width: int, height: int, supersample: int = 1,
               token: CancelToken = NEVER, use_cache: bool = True) -> tuple[np.ndarray, dict[str, Any]]:
    t0 = time.perf_counter()
    f, cached = get_field(p, width * supersample, height * supersample, token, use_cache)
    t1 = time.perf_counter()
    rgb = downsample(colorize(f, cp), supersample)
    t2 = time.perf_counter()
    stats = field_stats(f)
    stats.update(compute_ms=round((t1 - t0) * 1000, 1), color_ms=round((t2 - t1) * 1000, 1),
                 cached=cached, width=width, height=height, supersample=supersample)
    return rgb, stats


def field_stats(f: Field) -> dict[str, Any]:
    inside = float(f.inside.mean())
    out = ~f.inside
    vals = f.value[out]
    finite = vals[np.isfinite(vals)] if vals.size else vals
    s: dict[str, Any] = {"kind": f.kind, "inside_fraction": round(inside, 6),
                         "precision_ok": bool(f.meta.get("precision_ok", True))}
    if finite.size:
        s.update(value_min=float(finite.min()), value_max=float(finite.max()), value_mean=float(finite.mean()))
    if "formula" in f.meta:
        s["formula"] = f.meta["formula"]
    if "perturbation" in f.meta:
        s["perturbation"] = f.meta["perturbation"]
        s["engine"] = f.meta.get("engine")
    return s


def _tile_params(p: FractalParams, width: int, height: int, r0: int, r1: int) -> FractalParams:
    vp = p.viewport(width, height)
    cx, cy = vp.to_complex(width / 2, (r0 + r1) / 2)
    q = FractalParams.from_dict({**p.__dict__})
    q.center_x, q.center_y = cx, cy
    if p.center_x_hp is not None and p.center_y_hp is not None:
        # deep zoom: tile centre = exact hp centre + float offset (offset added in Decimal, no rounding to float)
        import math
        from decimal import Decimal, localcontext

        v = (height / 2 - (r0 + r1) / 2) * vp.pixel_size
        a = math.radians(p.rotation or 0.0)
        du, dv = -v * math.sin(a), v * math.cos(a)
        with localcontext() as ctx:
            ctx.prec = 400
            q.center_x_hp = str(Decimal(p.center_x_hp) + Decimal(du))
            q.center_y_hp = str(Decimal(p.center_y_hp) + Decimal(dv))
    return q


def render_tiled(p: FractalParams, cp: ColorParams, width: int, height: int, supersample: int = 1,
                 token: CancelToken = NEVER, tile_rows: int = 512, force_tiles: bool = False) -> np.ndarray:
    """High-resolution render in horizontal tiles (bounded memory)."""
    if not force_tiles and height * width <= 2048 * 2048 and supersample == 1:
        return render_rgb(p, cp, width, height, 1, token, use_cache=False)[0]
    if p.fractal == "fern":
        if width * height > 4096 * 4096:
            raise ValueError("Папоротник Барнсли экспортируется до 4096×4096 (гистограмма плотности)")
        return render_rgb(p, cp, width, height, supersample, token, use_cache=False)[0]
    if cp.color_mode == "histogram":
        # shared value distribution from a preview keeps tiles consistent
        pw = 512
        ph = max(8, int(round(pw * height / width)))
        pf = compute_field(p, pw, ph, token)
        cp.reference = np.sort(pf.value[~pf.inside].astype(np.float64))
    img = np.empty((height, width, 3), dtype=np.uint8)
    rows = max(8, tile_rows // supersample)
    for r0 in range(0, height, rows):
        r1 = min(height, r0 + rows)
        q = _tile_params(p, width, height, r0, r1)
        f = compute_field(q, width * supersample, (r1 - r0) * supersample, token.child())
        img[r0:r1] = downsample(colorize(f, cp), supersample)
        token.progress(r1 / height)
    return img


def encode(rgb: np.ndarray, fmt: str = "png", quality: int = 92, metadata: dict[str, Any] | None = None) -> bytes:
    im = Image.fromarray(rgb, "RGB")
    out = io.BytesIO()
    fmt = fmt.lower()
    if fmt == "png":
        info = PngImagePlugin.PngInfo()
        if metadata is not None:
            info.add_text("Software", f"FractalForge {__version__}")
            info.add_text("fractalforge", json.dumps({"engine": ENGINE_VERSION, **metadata}, ensure_ascii=False))
        im.save(out, format="PNG", pnginfo=info, optimize=False, compress_level=4)
    elif fmt in ("jpg", "jpeg"):
        if not (10 <= quality <= 100):
            raise ValueError("Качество JPEG должно быть 10–100")
        im.save(out, format="JPEG", quality=quality, subsampling=0 if quality >= 90 else 2)
    elif fmt == "webp":
        im.save(out, format="WEBP", quality=quality)
    else:
        raise ValueError("Формат изображения: png, jpeg или webp")
    return out.getvalue()


MEDIA = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "webp": "image/webp"}


def density_vmax(f: Field) -> float:
    return float(f.value.max()) if f.kind == DENSITY else 0.0
