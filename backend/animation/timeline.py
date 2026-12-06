"""Animation Engine: keyframe interpolation and frame-sequence export.

Numeric parameters are interpolated between neighbouring keyframes with an
easing function.  ``span`` (zoom) is interpolated geometrically so that a zoom
animation has constant perceived speed.  Non-numeric parameters (fractal type,
formula, sequence) switch at the keyframe where they change.
"""
from __future__ import annotations

import io
import math
import os
import shutil
import subprocess
import tempfile
import zipfile
from typing import Any, Callable, Optional

import numpy as np
from PIL import Image

from ..config import LIMITS
from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams
from ..render.colorize import ColorParams
from ..render.pipeline import encode, render_rgb

EASINGS: dict[str, Callable[[float], float]] = {
    "linear": lambda t: t,
    "ease-in": lambda t: t * t,
    "ease-out": lambda t: 1 - (1 - t) * (1 - t),
    "ease-in-out": lambda t: t * t * (3 - 2 * t),
    "hold": lambda t: 0.0,
}
GEOMETRIC = {"span", "escape_radius", "points"}
INTEGER = {"max_iter", "newton_degree", "depth", "points", "seed"}
COLOR_NUMERIC = {"color_density", "color_offset", "contrast"}


def validate_keyframes(keyframes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not (1 <= len(keyframes) <= 64):
        raise ValueError("Анимация должна содержать от 1 до 64 ключевых кадров")
    kfs = sorted(keyframes, key=lambda k: float(k["time"]))
    for k in kfs:
        t = float(k["time"])
        if not (math.isfinite(t) and t >= 0):
            raise ValueError("Время ключевого кадра должно быть неотрицательным")
        if k.get("easing", "ease-in-out") not in EASINGS:
            raise ValueError(f"Неизвестная интерполяция: {k.get('easing')}")
    times = [float(k["time"]) for k in kfs]
    if len(set(times)) != len(times):
        raise ValueError("Два ключевых кадра не могут иметь одинаковое время")
    return kfs


def _lerp(a: Any, b: Any, t: float, key: str) -> Any:
    if isinstance(a, bool) or isinstance(b, bool) or not isinstance(a, (int, float)) or not isinstance(b, (int, float)):
        return a if t < 1.0 else b
    if key in GEOMETRIC and a > 0 and b > 0:
        v = math.exp(math.log(a) + (math.log(b) - math.log(a)) * t)
    else:
        v = a + (b - a) * t
    return int(round(v)) if key in INTEGER else float(v)


def state_at(keyframes: list[dict[str, Any]], time_s: float) -> tuple[dict[str, Any], dict[str, Any]]:
    """Interpolated (fractal params, colour params) at ``time_s``."""
    kfs = validate_keyframes(keyframes)
    if time_s <= float(kfs[0]["time"]):
        return dict(kfs[0].get("params", {})), dict(kfs[0].get("color", {}))
    if time_s >= float(kfs[-1]["time"]):
        return dict(kfs[-1].get("params", {})), dict(kfs[-1].get("color", {}))
    for a, b in zip(kfs[:-1], kfs[1:]):
        ta, tb = float(a["time"]), float(b["time"])
        if ta <= time_s <= tb:
            u = (time_s - ta) / (tb - ta)
            e = EASINGS[b.get("easing", "ease-in-out")](u)
            pa, pb = a.get("params", {}), b.get("params", {})
            params = {k: _lerp(pa.get(k, pb.get(k)), pb.get(k, pa.get(k)), e, k) for k in set(pa) | set(pb)}
            ca, cb = a.get("color", {}), b.get("color", {})
            color = {}
            for k in set(ca) | set(cb):
                va, vb = ca.get(k, cb.get(k)), cb.get(k, ca.get(k))
                color[k] = _lerp(va, vb, e, k) if k in COLOR_NUMERIC else (va if e < 1 else vb)
            return params, color
    raise AssertionError("unreachable")  # pragma: no cover


def frame_times(duration: float, fps: int) -> list[float]:
    if not (0.1 <= duration <= 600):
        raise ValueError("Длительность анимации: 0.1–600 с")
    if not (1 <= fps <= 60):
        raise ValueError("Частота кадров: 1–60")
    n = max(1, int(round(duration * fps)))
    if n > LIMITS.max_animation_frames:
        raise ValueError(f"Слишком много кадров ({n}); лимит {LIMITS.max_animation_frames}")
    return [i / fps for i in range(n)]


def render_frame(keyframes: list[dict[str, Any]], time_s: float, width: int, height: int,
                 supersample: int = 1, token: CancelToken = NEVER) -> np.ndarray:
    params, color = state_at(keyframes, time_s)
    rgb, _ = render_rgb(FractalParams.from_dict(params), ColorParams.from_dict(color), width, height,
                        supersample, token)
    return rgb


def ffmpeg_path() -> Optional[str]:
    return shutil.which("ffmpeg")


def export_sequence(keyframes: list[dict[str, Any]], duration: float, fps: int, width: int, height: int,
                    fmt: str, out_dir: str, supersample: int = 1, token: CancelToken = NEVER) -> tuple[str, str, str]:
    """Render all frames and pack them. Returns (path, filename, media type)."""
    if width * height > 1920 * 1080:
        raise ValueError("Максимальное разрешение кадра анимации 1920×1080")
    times = frame_times(duration, fps)
    tmp = tempfile.mkdtemp(prefix="ff-frames-", dir=out_dir)
    frames = []
    for i, t in enumerate(times):
        token.check()
        rgb = render_frame(keyframes, t, width, height, supersample, token.child())
        path = os.path.join(tmp, f"frame_{i:05d}.png")
        Image.fromarray(rgb, "RGB").save(path, format="PNG", compress_level=3)
        frames.append(path)
        token.progress((i + 1) / (len(times) + 1))
    if fmt == "zip":
        out = os.path.join(out_dir, "frames.zip")
        with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
            for p in frames:
                z.write(p, arcname=os.path.basename(p))
        media, name = "application/zip", "fractalforge_frames.zip"
    elif fmt == "gif":
        out = os.path.join(out_dir, "animation.gif")
        imgs = [Image.open(p).convert("P", palette=Image.Palette.ADAPTIVE, colors=255) for p in frames]
        imgs[0].save(out, save_all=True, append_images=imgs[1:], duration=int(1000 / fps), loop=0, optimize=False)
        media, name = "image/gif", "fractalforge.gif"
    elif fmt == "mp4":
        exe = ffmpeg_path()
        if not exe:
            raise ValueError("FFmpeg не найден: экспорт MP4 недоступен, используйте ZIP или GIF")
        out = os.path.join(out_dir, "animation.mp4")
        cmd = [exe, "-y", "-loglevel", "error", "-framerate", str(fps), "-i", os.path.join(tmp, "frame_%05d.png"),
               "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", out]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        if proc.returncode != 0 or not os.path.exists(out):
            raise ValueError(f"FFmpeg завершился с ошибкой: {proc.stderr.strip()[:400]}")
        media, name = "video/mp4", "fractalforge.mp4"
    else:
        raise ValueError("Формат экспорта анимации: zip, gif или mp4")
    for p in frames:
        os.remove(p)
    os.rmdir(tmp)
    token.progress(1.0)
    return out, name, media


def preview_png(keyframes: list[dict[str, Any]], time_s: float, width: int, height: int,
                token: CancelToken = NEVER) -> bytes:
    return encode(render_frame(keyframes, time_s, width, height, 1, token), "png")


def contact_sheet(keyframes: list[dict[str, Any]], duration: float, count: int = 8, thumb: int = 160) -> bytes:
    """Strip of evenly spaced frames (timeline thumbnails)."""
    count = max(2, min(24, count))
    h = int(thumb * 3 / 4)
    sheet = Image.new("RGB", (thumb * count, h))
    for i in range(count):
        t = duration * i / (count - 1)
        sheet.paste(Image.fromarray(render_frame(keyframes, t, thumb, h), "RGB"), (i * thumb, 0))
    out = io.BytesIO()
    sheet.save(out, format="PNG")
    return out.getvalue()
