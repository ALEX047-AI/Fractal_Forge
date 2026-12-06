"""Palette Engine: built-in gradients, validation and lookup tables."""
from __future__ import annotations

import re
from typing import Any, Iterable

import numpy as np

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
LUT_SIZE = 2048
INTERPOLATIONS = ("linear", "smooth", "step")


def _stops(*pairs: tuple[float, str]) -> list[dict[str, Any]]:
    return [{"pos": p, "color": c} for p, c in pairs]


BUILTIN: list[dict[str, Any]] = [
    {"id": "cosmic", "name": ["Космос", "Cosmic"], "stops": _stops((0, "#05060f"), (0.22, "#2a1a6b"), (0.42, "#7b3fe4"), (0.62, "#e05ac0"), (0.8, "#ffd6a5"), (1, "#ffffff"))},
    {"id": "aurora", "name": ["Аврора", "Aurora"], "stops": _stops((0, "#03131a"), (0.25, "#0e7490"), (0.5, "#22d3ee"), (0.72, "#34d399"), (0.9, "#d9f99d"), (1, "#f8fafc"))},
    {"id": "inferno", "name": ["Инферно", "Inferno"], "stops": _stops((0, "#0a0306"), (0.3, "#6b1220"), (0.55, "#d43f1f"), (0.75, "#fbbf24"), (0.9, "#fff7cc"), (1, "#ffffff"))},
    {"id": "ocean", "name": ["Океан", "Ocean"], "stops": _stops((0, "#020c1b"), (0.28, "#0b3a6b"), (0.52, "#1a7fb5"), (0.74, "#4fd1c5"), (0.92, "#d6f5ff"), (1, "#ffffff"))},
    {"id": "neon", "name": ["Неон", "Neon"], "stops": _stops((0, "#08040f"), (0.25, "#7c2dff"), (0.5, "#22d3ee"), (0.72, "#a3e635"), (0.9, "#f472b6"), (1, "#ffffff"))},
    {"id": "mono", "name": ["Монохром", "Monochrome"], "stops": _stops((0, "#05070b"), (0.5, "#6b7280"), (0.8, "#d1d5db"), (1, "#ffffff"))},
    {"id": "gold", "name": ["Золото", "Gold"], "stops": _stops((0, "#120c02"), (0.3, "#6b3f07"), (0.58, "#c98f16"), (0.8, "#f7d774"), (1, "#fffdf3"))},
    {"id": "deepspace", "name": ["Глубокий космос", "Deep space"], "stops": _stops((0, "#03040c"), (0.3, "#12224a"), (0.55, "#3b5bdb"), (0.75, "#8b5cf6"), (0.92, "#c4b5fd"), (1, "#f5f3ff"))},
    {"id": "scientific", "name": ["Научная", "Scientific"], "stops": _stops((0, "#0b1220"), (0.2, "#1d4ed8"), (0.4, "#22d3ee"), (0.6, "#34d399"), (0.8, "#fbbf24"), (1, "#f87171"))},
    {"id": "fire", "name": ["Огонь", "Fire"], "stops": _stops((0, "#0c0818"), (0.5, "#d93f18"), (1, "#ffe680"))},
    {"id": "glacier", "name": ["Ледник", "Glacier"], "stops": _stops((0, "#061018"), (0.35, "#1e3a5f"), (0.6, "#7dd3fc"), (0.85, "#e0f2fe"), (1, "#ffffff"))},
    {"id": "viridis", "name": ["Viridis", "Viridis"], "stops": _stops((0, "#440154"), (0.25, "#3b528b"), (0.5, "#21918c"), (0.75, "#5ec962"), (1, "#fde725"))},
]
# The MVP palettes ("ocean", "fire", "mono") keep working through these ids.
BY_ID = {p["id"]: p for p in BUILTIN}


def validate_stops(stops: Iterable[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for s in stops:
        pos = float(s["pos"])
        color = str(s["color"])
        if not (0.0 <= pos <= 1.0):
            raise ValueError("Позиция цветовой точки должна быть в диапазоне 0–1")
        if not HEX.match(color):
            raise ValueError(f"Цвет «{color}» должен быть в формате #RRGGBB")
        out.append({"pos": pos, "color": color.lower()})
    if len(out) < 2:
        raise ValueError("Палитра должна содержать не менее двух цветовых точек")
    if len(out) > 64:
        raise ValueError("Палитра может содержать не более 64 цветовых точек")
    return sorted(out, key=lambda s: s["pos"])


def hex_to_rgb(color: str) -> tuple[int, int, int]:
    h = color.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def build_lut(stops: list[dict[str, Any]], interpolation: str = "linear", size: int = LUT_SIZE) -> np.ndarray:
    """(size, 3) uint8 lookup table sampled on [0, 1]."""
    if interpolation not in INTERPOLATIONS:
        raise ValueError("Интерполяция палитры: linear, smooth или step")
    s = validate_stops(stops)
    pos = np.array([x["pos"] for x in s])
    cols = np.array([hex_to_rgb(x["color"]) for x in s], dtype=np.float64)
    t = np.linspace(0.0, 1.0, size)
    if interpolation == "step":
        k = np.clip(np.searchsorted(pos, t, side="right") - 1, 0, len(s) - 1)
        return cols[k].astype(np.uint8)
    k = np.clip(np.searchsorted(pos, t, side="right") - 1, 0, len(s) - 2)
    span = np.maximum(pos[k + 1] - pos[k], 1e-12)
    f = np.clip((t - pos[k]) / span, 0, 1)
    if interpolation == "smooth":
        f = f * f * (3 - 2 * f)
    rgb = cols[k] * (1 - f)[:, None] + cols[k + 1] * f[:, None]
    rgb[t < pos[0]] = cols[0]
    rgb[t > pos[-1]] = cols[-1]
    return np.clip(np.round(rgb), 0, 255).astype(np.uint8)


def resolve(palette: str | None, stops: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    if stops:
        return validate_stops(stops)
    pid = palette or "cosmic"
    if pid not in BY_ID:
        raise ValueError(f"Неизвестная палитра: {pid}")
    return BY_ID[pid]["stops"]
