"""Animation Engine: keyframe interpolation and frame-sequence export.

Numeric parameters are interpolated between neighbouring keyframes with an
easing function.  ``span`` (zoom) is interpolated geometrically so that a zoom
animation has constant perceived speed.  Non-numeric parameters (fractal type,
formula, sequence) switch at the keyframe where they change.
"""

from __future__ import annotations

import itertools
import math
import shutil
import subprocess
import tempfile
import zipfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

from ..config import LIMITS
from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams
from ..errors import FFError
from ..render.colorize import ColorParams
from ..render.pipeline import encode, render_rgb

EASINGS: dict[str, Callable[[float], float]] = {
    "linear": lambda t: t,
    "ease-in": lambda t: t * t,
    "ease-out": lambda t: 1 - (1 - t) * (1 - t),
    "ease-in-out": lambda t: t * t * (3 - 2 * t),
    "hold": lambda t: 0.0,
}
#: interpolated on a log scale (positive quantities whose ratio, not difference, is perceived)
GEOMETRIC = {"span", "escape_radius", "points"}
INTEGER = {"max_iter", "newton_degree", "depth", "points", "seed"}
COLOR_NUMERIC = {"color_density", "color_offset", "contrast"}
MAX_KEYFRAMES = 64
DURATION_RANGE = (0.1, 600.0)
FPS_RANGE = (1, 60)
#: largest exported frame (Full HD)
MAX_FRAME = (1920, 1080)
FFMPEG_TIMEOUT_S = 600


def validate_keyframes(keyframes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Keyframes sorted by time; raises :class:`FFError` for counts, times or easings out of contract."""
    if not (1 <= len(keyframes) <= MAX_KEYFRAMES):
        raise FFError("keyframes_count", max=MAX_KEYFRAMES)
    kfs = sorted(keyframes, key=lambda k: float(k["time"]))
    for k in kfs:
        t = float(k["time"])
        if not (math.isfinite(t) and t >= 0):
            raise FFError("keyframe_time_invalid")
        if k.get("easing", "ease-in-out") not in EASINGS:
            raise FFError("easing_unknown", easing=k.get("easing"))
    times = [float(k["time"]) for k in kfs]
    if len(set(times)) != len(times):
        raise FFError("keyframes_duplicate_time")
    return kfs


def _lerp(a: Any, b: Any, t: float, key: str) -> Any:
    if isinstance(a, bool) or isinstance(b, bool) or not isinstance(a, (int, float)) or not isinstance(b, (int, float)):
        return a if t < 1.0 else b
    if key in GEOMETRIC and a > 0 and b > 0:
        v = math.exp(math.log(a) + (math.log(b) - math.log(a)) * t)
    else:
        v = a + (b - a) * t
    return round(v) if key in INTEGER else float(v)


def state_at(keyframes: list[dict[str, Any]], time_s: float) -> tuple[dict[str, Any], dict[str, Any]]:
    """Interpolated (fractal params, colour params) at ``time_s``.

    The easing of keyframe *b* shapes the segment that ends at *b*; at a
    keyframe's own time the state is exactly that keyframe's.
    """
    kfs = validate_keyframes(keyframes)
    if not math.isfinite(time_s):
        raise FFError("keyframe_time_invalid")
    if time_s <= float(kfs[0]["time"]):
        return dict(kfs[0].get("params", {})), dict(kfs[0].get("color", {}))
    if time_s >= float(kfs[-1]["time"]):
        return dict(kfs[-1].get("params", {})), dict(kfs[-1].get("color", {}))
    a, b = next((a, b) for a, b in itertools.pairwise(kfs) if float(a["time"]) <= time_s < float(b["time"]))
    ta, tb = float(a["time"]), float(b["time"])
    e = EASINGS[b.get("easing", "ease-in-out")]((time_s - ta) / (tb - ta))
    pa, pb = a.get("params", {}), b.get("params", {})
    params = {k: _lerp(pa.get(k, pb.get(k)), pb.get(k, pa.get(k)), e, k) for k in set(pa) | set(pb)}
    ca, cb = a.get("color", {}), b.get("color", {})
    color = {}
    for k in set(ca) | set(cb):
        va, vb = ca.get(k, cb.get(k)), cb.get(k, ca.get(k))
        color[k] = _lerp(va, vb, e, k) if k in COLOR_NUMERIC else (va if e < 1 else vb)
    return params, color


def frame_times(duration: float, fps: int) -> list[float]:
    """Frame timestamps ``i / fps`` covering ``duration``; raises :class:`FFError` beyond the limits."""
    if not (DURATION_RANGE[0] <= duration <= DURATION_RANGE[1]):
        raise FFError("animation_duration_range", lo=DURATION_RANGE[0], hi=DURATION_RANGE[1])
    if not (FPS_RANGE[0] <= fps <= FPS_RANGE[1]):
        raise FFError("animation_fps_range", lo=FPS_RANGE[0], hi=FPS_RANGE[1])
    n = max(1, round(duration * fps))
    if n > LIMITS.max_animation_frames:
        raise FFError("animation_too_many_frames", frames=n, max=LIMITS.max_animation_frames)
    return [i / fps for i in range(n)]


def render_frame(
    keyframes: list[dict[str, Any]],
    time_s: float,
    width: int,
    height: int,
    supersample: int = 1,
    *,
    token: CancelToken = NEVER,
) -> np.ndarray:
    """RGB image of the animation state at ``time_s``."""
    params, color = state_at(keyframes, time_s)
    rgb, _ = render_rgb(
        FractalParams.from_dict(params), ColorParams.from_dict(color), width, height, supersample, token=token
    )
    return rgb


def ffmpeg_path() -> str | None:
    """Path of the ``ffmpeg`` executable on PATH, if any (MP4 export needs it)."""
    return shutil.which("ffmpeg")


def export_sequence(
    keyframes: list[dict[str, Any]],
    duration: float,
    fps: int,
    width: int,
    height: int,
    *,
    fmt: str,
    out_dir: Path,
    supersample: int = 1,
    token: CancelToken = NEVER,
) -> tuple[Path, str, str]:
    """Render all frames into ``out_dir`` and pack them as ZIP, GIF or MP4.

    Returns ``(path, download name, media type)``.  Intermediate PNG frames are
    removed even when rendering fails or is cancelled.
    """
    if fmt not in ("zip", "gif", "mp4"):
        raise FFError("animation_format_invalid")
    if width * height > MAX_FRAME[0] * MAX_FRAME[1]:
        raise FFError("animation_frame_too_large", max_w=MAX_FRAME[0], max_h=MAX_FRAME[1])
    exe = ffmpeg_path() if fmt == "mp4" else None
    if fmt == "mp4" and not exe:
        raise FFError("ffmpeg_missing")
    times = frame_times(duration, fps)
    out_dir = Path(out_dir)
    tmp = Path(tempfile.mkdtemp(prefix="ff-frames-", dir=out_dir))
    try:
        frames = []
        for i, t in enumerate(times):
            token.check()
            rgb = render_frame(keyframes, t, width, height, supersample, token=token.child())
            path = tmp / f"frame_{i:05d}.png"
            Image.fromarray(rgb, "RGB").save(path, format="PNG", compress_level=3)
            frames.append(path)
            token.progress((i + 1) / (len(times) + 1))
        if fmt == "zip":
            out = out_dir / "frames.zip"
            with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
                for f in frames:
                    z.write(f, arcname=f.name)
            media, name = "application/zip", "fractalforge_frames.zip"
        elif fmt == "gif":
            out = out_dir / "animation.gif"
            imgs = [Image.open(f).convert("P", palette=Image.Palette.ADAPTIVE, colors=255) for f in frames]
            imgs[0].save(out, save_all=True, append_images=imgs[1:], duration=int(1000 / fps), loop=0, optimize=False)
            media, name = "image/gif", "fractalforge.gif"
        else:
            out = out_dir / "animation.mp4"
            _encode_mp4(str(exe), tmp, fps, out)
            media, name = "video/mp4", "fractalforge.mp4"
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    token.progress(1.0)
    return out, name, media


def _encode_mp4(exe: str, frames_dir: Path, fps: int, out: Path) -> None:
    # H.264 with yuv420p needs even dimensions: pad by at most one pixel
    cmd = [
        exe, "-y", "-loglevel", "error", "-framerate", str(fps), "-i", str(frames_dir / "frame_%05d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", str(out),
    ]  # fmt: skip
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=FFMPEG_TIMEOUT_S, check=False)
    if proc.returncode != 0 or not out.exists():
        raise FFError("ffmpeg_failed", detail=proc.stderr.strip()[:400])


def preview_png(
    keyframes: list[dict[str, Any]], time_s: float, width: int, height: int, token: CancelToken = NEVER
) -> bytes:
    """PNG of one animation frame (timeline preview)."""
    return encode(render_frame(keyframes, time_s, width, height, 1, token=token), "png")
