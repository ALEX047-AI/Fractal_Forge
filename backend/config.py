"""Resource limits and runtime configuration.

All limits can be overridden with environment variables so that a weaker or a
stronger machine can be accommodated without code changes.
"""
from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path


def _int_env(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


def _float_env(name: str, default: float) -> float:
    try:
        return float(os.environ.get(name, default))
    except ValueError:
        return default


@dataclass(frozen=True)
class Limits:
    # interactive render (Studio, previews)
    max_render_pixels: int = _int_env("FF_MAX_RENDER_PIXELS", 2560 * 1600)
    # high resolution export (rendered tile by tile)
    max_export_pixels: int = _int_env("FF_MAX_EXPORT_PIXELS", 8192 * 8192)
    max_side: int = _int_env("FF_MAX_SIDE", 8192)
    max_iter: int = _int_env("FF_MAX_ITER", 20000)
    # upper bound for (pixels * iterations) of one interactive request
    max_work: float = _float_env("FF_MAX_WORK", 4.0e9)
    max_supersample: int = 3
    request_timeout_s: float = _float_env("FF_REQUEST_TIMEOUT", 120.0)
    max_jobs_running: int = _int_env("FF_MAX_JOBS", 2)
    max_jobs_kept: int = 64
    max_upload_bytes: int = _int_env("FF_MAX_UPLOAD", 16 * 1024 * 1024)
    max_upload_pixels: int = _int_env("FF_MAX_UPLOAD_PIXELS", 4096 * 4096)
    max_3d_pixels: int = _int_env("FF_MAX_3D_PIXELS", 1280 * 800)
    max_animation_frames: int = _int_env("FF_MAX_FRAMES", 1800)
    max_fern_points: int = 6_000_000
    cache_bytes: int = _int_env("FF_CACHE_BYTES", 256 * 1024 * 1024)
    worker_threads: int = max(1, min(8, (os.cpu_count() or 2)))


LIMITS = Limits()


def data_dir() -> Path:
    """Directory for projects, library collections and job artefacts."""
    root = Path(os.environ.get("FRACTALFORGE_DATA", Path(__file__).resolve().parent.parent / "data"))
    root.mkdir(parents=True, exist_ok=True)
    return root
