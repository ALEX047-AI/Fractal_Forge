"""Resource limits and runtime configuration.

All limits can be overridden with environment variables so that a weaker or a
stronger machine can be accommodated without code changes.
"""

from __future__ import annotations

import os
import sys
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


APP_NAME = "FractalForge"
REPO_ROOT = Path(__file__).resolve().parent.parent


def is_frozen() -> bool:
    """True inside the packaged (PyInstaller) desktop build."""
    return bool(getattr(sys, "frozen", False))


def _platform_dirs() -> dict[str, Path]:
    """Per-user locations following each platform's conventions.

    Windows: data and config in %APPDATA% (roaming, survives reinstall),
    cache and logs in %LOCALAPPDATA%. Linux and other POSIX systems: the XDG
    base directory specification with its documented fallbacks.
    """
    home = Path.home()
    if sys.platform == "win32":
        roaming = Path(os.environ.get("APPDATA") or home / "AppData" / "Roaming") / APP_NAME
        local = Path(os.environ.get("LOCALAPPDATA") or home / "AppData" / "Local") / APP_NAME
        return {
            "data": roaming / "data",
            "config": roaming / "config",
            "cache": local / "cache",
            "logs": local / "logs",
        }
    if sys.platform == "darwin":
        lib = home / "Library"
        return {
            "data": lib / "Application Support" / APP_NAME,
            "config": lib / "Preferences" / APP_NAME,
            "cache": lib / "Caches" / APP_NAME,
            "logs": lib / "Logs" / APP_NAME,
        }

    def xdg(var: str, fallback: Path) -> Path:
        value = os.environ.get(var)
        # The XDG spec says relative paths are invalid and must be ignored.
        return Path(value) if value and Path(value).is_absolute() else fallback

    name = APP_NAME.lower()
    state = xdg("XDG_STATE_HOME", home / ".local" / "state") / name
    return {
        "data": xdg("XDG_DATA_HOME", home / ".local" / "share") / name,
        "config": xdg("XDG_CONFIG_HOME", home / ".config") / name,
        "cache": xdg("XDG_CACHE_HOME", home / ".cache") / name,
        "logs": state / "logs",
    }


def user_dir(kind: str) -> Path:
    """Directory for ``kind`` in {"data", "config", "cache", "logs"}, created on demand.

    Resolution order: ``FRACTALFORGE_DATA`` (one root with sub-folders — used by
    tests and portable installs), platform directories for the packaged app or
    when ``FF_USER_DIRS=1``, otherwise ``<repo>/data`` for a source checkout.
    """
    if kind not in ("data", "config", "cache", "logs"):
        raise KeyError(kind)
    override = os.environ.get("FRACTALFORGE_DATA")
    if override:
        root = Path(override)
        path = root if kind == "data" else root / kind
    elif is_frozen() or os.environ.get("FF_USER_DIRS") == "1":
        path = _platform_dirs()[kind]
    else:
        path = REPO_ROOT / "data" if kind == "data" else REPO_ROOT / "data" / kind
    path.mkdir(parents=True, exist_ok=True)
    return path


def data_dir() -> Path:
    """Directory for projects, library collections, experiments and studies."""
    return user_dir("data")


def cache_dir() -> Path:
    """Disposable files: job artefacts, temporary exports."""
    return user_dir("cache")


def logs_dir() -> Path:
    return user_dir("logs")
