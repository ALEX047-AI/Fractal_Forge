"""Rendering Engine: map a :class:`Field` to RGB pixels.

Colouring never changes the field — tests assert that escape data are identical
for every palette.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Optional

import numpy as np

from ..core.field import DENSITY, ESCAPE, LYAPUNOV, MASK, NEWTON, Field
from .palettes import HEX, build_lut, hex_to_rgb, resolve

COLOR_MODES = ("cyclic", "normalized", "log", "histogram")


@dataclass
class ColorParams:
    palette: str = "cosmic"
    stops: Optional[list[dict[str, Any]]] = None
    interpolation: str = "linear"
    color_mode: str = "cyclic"
    color_density: float = 1.0
    color_offset: float = 0.0
    contrast: float = 1.0
    invert: bool = False
    interior_color: str = "#070a12"
    reference: Optional[np.ndarray] = field(default=None, repr=False)  # sorted values for tiled histogram

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> "ColorParams":
        return cls(**{k: v for k, v in d.items() if k in cls.__dataclass_fields__ and k != "reference"})

    def validate(self) -> None:
        if self.color_mode not in COLOR_MODES:
            raise ValueError("Режим окраски: cyclic, normalized, log или histogram")
        if not (0.01 <= self.color_density <= 100):
            raise ValueError("Плотность цвета должна быть в диапазоне 0.01–100")
        if not (0.1 <= self.contrast <= 10):
            raise ValueError("Контраст должен быть в диапазоне 0.1–10")
        if not HEX.match(self.interior_color or ""):
            raise ValueError("Цвет внутренней области должен быть в формате #RRGGBB")


def _lut_lookup(lut: np.ndarray, t: np.ndarray) -> np.ndarray:
    idx = np.clip((t * (len(lut) - 1)).astype(np.int64), 0, len(lut) - 1)
    return lut[idx]


def _shape_t(t: np.ndarray, cp: ColorParams, wrap: bool) -> np.ndarray:
    t = t + cp.color_offset
    t = np.mod(t, 1.0) if wrap else np.clip(t, 0.0, 1.0)
    if cp.contrast != 1.0:
        t = np.power(t, 1.0 / cp.contrast)
    if cp.invert:
        t = 1.0 - t
    return t


def colorize(f: Field, cp: ColorParams) -> np.ndarray:
    """Return an (H, W, 3) uint8 image."""
    cp.validate()
    lut = build_lut(resolve(cp.palette, cp.stops), cp.interpolation)
    h, w = f.shape
    img = np.empty((h, w, 3), dtype=np.uint8)
    img[:] = np.array(hex_to_rgb(cp.interior_color), dtype=np.uint8)
    out = ~f.inside

    if f.kind == ESCAPE:
        mu = f.value[out].astype(np.float64)
        mi = max(f.max_iter, 1)
        if cp.color_mode == "cyclic":
            t = mu * cp.color_density * 0.02
            wrap = True
        elif cp.color_mode == "normalized":
            t = mu / mi * cp.color_density
            wrap = cp.color_density > 1
        elif cp.color_mode == "log":
            t = np.log1p(mu) / np.log1p(mi) * cp.color_density
            wrap = cp.color_density > 1
        else:  # histogram equalisation
            ref = cp.reference if cp.reference is not None else np.sort(mu)
            t = np.searchsorted(ref, mu, side="right") / max(len(ref), 1) * cp.color_density
            wrap = cp.color_density > 1
        img[out] = _lut_lookup(lut, _shape_t(t, cp, wrap))
        return img

    if f.kind == NEWTON:
        n = max(int(f.meta.get("roots", 3)), 1)
        root = f.extra[out].astype(np.float64)
        it = f.value[out].astype(np.float64)
        t = _shape_t((root + 0.5) / n, cp, True)
        base = _lut_lookup(lut, t).astype(np.float64)
        shade = 0.25 + 0.75 * np.exp(-it * 0.06 * cp.color_density)
        img[out] = np.clip(base * shade[:, None], 0, 255).astype(np.uint8)
        return img

    if f.kind == LYAPUNOV:
        lam = f.value[out].astype(np.float64)
        t = np.clip(-lam * 0.5 * cp.color_density, 0, 1)
        img[out] = _lut_lookup(lut, _shape_t(t, cp, False))
        return img

    if f.kind == DENSITY:
        v = f.value.astype(np.float64)
        vmax = float(f.meta.get("vmax") or v.max() or 1.0)
        hit = f.inside
        t = np.clip(v[hit] / vmax, 0, 1) * cp.color_density
        img[hit] = _lut_lookup(lut, _shape_t(0.15 + 0.85 * t, cp, cp.color_density > 1))
        return img

    if f.kind == MASK:
        ins = f.inside
        t = 0.15 + 0.7 * f.value[ins].astype(np.float64) * cp.color_density
        img[ins] = _lut_lookup(lut, _shape_t(t, cp, True))
        return img

    raise ValueError(f"Неизвестный тип поля: {f.kind}")


def downsample(img: np.ndarray, factor: int) -> np.ndarray:
    if factor <= 1:
        return img
    h, w, c = img.shape
    return img.reshape(h // factor, factor, w // factor, factor, c).mean(axis=(1, 3)).round().astype(np.uint8)
