"""Project Storage: versioned JSON projects, migration and a small user library.

Format ``fractalforge.project.v2`` (see docs/DEVELOPER_GUIDE.md):

    schema_version, app_version, engine_version, id, name, created, modified,
    fractal{...}, color{...}, bookmarks[], formulas[], palettes[], experiments[],
    discoveries[], animation{}, studio3d{}, notes

Older formats are migrated on load:
* ``fractalforge.project.v1`` — MVP export ``{"schema_version", "render": {...}}``;
* the Base44 prototype export ``{"view": {...}, "paletteId": ...}``.
Corrupted or incompatible files raise :class:`ProjectError` with a clear message.
"""

from __future__ import annotations

import contextlib
import json
import os
import re
import tempfile
import threading
import time
import uuid
from pathlib import Path
from typing import Any

from .. import ENGINE_VERSION, __version__
from ..config import data_dir
from ..core import registry
from ..core.compute import FractalParams
from ..errors import FFError, render
from ..render.palettes import validate_stops

SCHEMA = "fractalforge.project.v2"
SUPPORTED = ("fractalforge.project.v1", SCHEMA)
MAX_PROJECT_MB = 8
MAX_PROJECT_BYTES = MAX_PROJECT_MB * 1024 * 1024
#: a project's list sections (bookmarks, experiments…) and a library collection are bounded
MAX_SECTION_ITEMS = 500
MAX_LIBRARY_ITEMS = 1000
MAX_LIBRARY_ITEM_BYTES = 512 * 1024
MAX_NAME_CHARS = 120
MAX_NOTES_CHARS = 20_000
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{3,63}$")
LIST_KEYS = ("bookmarks", "formulas", "palettes", "experiments", "discoveries")
COLLECTIONS = ("formulas", "palettes", "favorites", "experiments", "discoveries", "bookmarks")
_LOCK = threading.Lock()


class ProjectError(FFError):
    """Corrupted, incompatible or invalid project / library data (HTTP 422)."""


def _dir(name: str) -> Path:
    d = data_dir() / name
    d.mkdir(parents=True, exist_ok=True)
    return d


def _atomic_write(path: Path, data: Any) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2)
    if len(text.encode()) > MAX_PROJECT_BYTES:
        raise ProjectError("project_too_large", max_mb=MAX_PROJECT_MB)
    fd, name = tempfile.mkstemp(dir=path.parent, prefix=".tmp-", suffix=".json")
    tmp = Path(name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        tmp.replace(path)  # atomic on the same file system: readers never see a partial file
    finally:
        tmp.unlink(missing_ok=True)


def new_id() -> str:
    """Fresh project identifier (matches ``ID_RE``)."""
    return "p-" + uuid.uuid4().hex[:12]


def _clean_params(d: dict[str, Any]) -> dict[str, Any]:
    p = FractalParams.from_dict(d)
    try:
        p.validate()
    except ValueError as exc:
        raise ProjectError("project_bad_params", detail=exc) from exc
    return dict(p.__dict__)


def _clean_color(d: dict[str, Any]) -> dict[str, Any]:
    out = {
        k: v
        for k, v in d.items()
        if k
        in (
            "palette",
            "stops",
            "interpolation",
            "color_mode",
            "color_density",
            "color_offset",
            "contrast",
            "invert",
            "interior_color",
        )
    }
    if out.get("stops"):
        try:
            out["stops"] = validate_stops(out["stops"])
        except (ValueError, KeyError, TypeError) as exc:
            raise ProjectError("project_bad_palette", detail=exc) from exc
    return out


def migrate(data: Any) -> dict[str, Any]:
    """Convert a v1 (MVP) or Base44-prototype project to the current schema; v2 passes through."""
    if not isinstance(data, dict):
        raise ProjectError("project_not_object")
    version = data.get("schema_version")
    if version is None and isinstance(data.get("view"), dict):
        # Base44 prototype export
        v = data["view"]
        fam = {"burningship": "burningship"}.get(v.get("type"), v.get("type", "mandelbrot"))
        if fam not in registry.BY_ID:
            fam = "mandelbrot"
        zoom = float(v.get("zoom", 1) or 1)
        params = {
            "fractal": fam,
            "center_x": float(v.get("centerX", -0.6)),
            "center_y": float(v.get("centerY", 0)),
            "span": 3.4 / zoom,
            "max_iter": int(v.get("maxIter", 240)),
            "escape_radius": float(v.get("escape", 4)),
            "power": float(v.get("power", 3) if fam == "multibrot" else 3),
            "c_re": float(v.get("juliaRe", -0.4)),
            "c_im": float(v.get("juliaIm", 0.6)),
            "depth": int(v.get("geometricDepth", 7)),
        }
        return {
            "schema_version": SCHEMA,
            "name": data.get("name", render("project_default_name_base44", "ru")),
            "fractal": params,
            "color": {
                "palette": data.get("paletteId", "cosmic"),
                "color_offset": float(v.get("offset", 0)) % 1,
                "invert": bool(v.get("invert", False)),
                "interior_color": v.get("interior", "#070a12"),
            },
            "migrated_from": "base44-prototype",
        }
    if version == "fractalforge.project.v1":
        r = data.get("render")
        if not isinstance(r, dict):
            raise ProjectError("project_v1_no_render")
        params = {
            "fractal": r.get("model", "mandelbrot"),
            "center_x": r.get("center_x", -0.5),
            "center_y": r.get("center_y", 0.0),
            "span": r.get("span", 3.2),
            "max_iter": r.get("max_iter", 150),
            "c_re": r.get("c_real", -0.7),
            "c_im": r.get("c_imag", 0.27015),
            "escape_radius": 2.0,
        }
        return {
            "schema_version": SCHEMA,
            "name": data.get("name", render("project_default_name_mvp", "ru")),
            "fractal": params,
            "color": {"palette": r.get("palette", "ocean")},
            "output": {"width": r.get("width", 800), "height": r.get("height", 600)},
            "migrated_from": "fractalforge.project.v1",
        }
    if version == SCHEMA:
        return data
    raise ProjectError("project_version_unsupported", version=repr(version), supported=", ".join(SUPPORTED))


def normalize(data: Any) -> dict[str, Any]:
    """Migrate and validate a project; returns the canonical v2 document (new id if missing/invalid)."""
    d = migrate(data)
    name = str(d.get("name") or render("project_default_name", "ru")).strip()[:MAX_NAME_CHARS]
    if not isinstance(d.get("fractal", {}), dict) or not isinstance(d.get("color", {}), dict):
        raise ProjectError("project_sections_not_objects")
    out: dict[str, Any] = {
        "schema_version": SCHEMA,
        "app_version": __version__,
        "engine_version": ENGINE_VERSION,
        "id": d.get("id") if isinstance(d.get("id"), str) and ID_RE.match(d.get("id", "")) else new_id(),
        "name": name,
        "created": float(d.get("created") or time.time()),
        "modified": time.time(),
        "fractal": _clean_params(d.get("fractal", {})),
        "color": _clean_color(d.get("color", {})),
    }
    for k in LIST_KEYS:
        v = d.get(k, [])
        if not isinstance(v, list):
            raise ProjectError("project_section_not_list", section=k)
        if len(v) > MAX_SECTION_ITEMS:
            raise ProjectError("project_section_too_large", section=k)
        out[k] = v
    for k in ("animation", "studio3d", "output"):
        v = d.get(k, {})
        if not isinstance(v, dict):
            raise ProjectError("project_section_not_object", section=k)
        out[k] = v
    out["notes"] = str(d.get("notes", ""))[:MAX_NOTES_CHARS]
    if "migrated_from" in d:
        out["migrated_from"] = d["migrated_from"]
    return out


def parse_bytes(raw: bytes) -> dict[str, Any]:
    """Decode (UTF-8, optional BOM), migrate and validate a project file."""
    if len(raw) > MAX_PROJECT_BYTES:
        raise ProjectError("project_too_large", max_mb=MAX_PROJECT_MB)
    try:
        data = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ProjectError("project_corrupt", detail=str(exc)) from exc
    return normalize(data)


def _path(pid: str) -> Path:
    if not ID_RE.match(pid):
        raise ProjectError("project_bad_id")
    return _dir("projects") / f"{pid}.json"


def save(data: dict[str, Any]) -> dict[str, Any]:
    """Validate and store a project (keeps the original ``created`` time of an existing id)."""
    proj = normalize(data)
    with _LOCK:
        p = _path(proj["id"])
        if p.exists():
            with contextlib.suppress(OSError, json.JSONDecodeError):
                proj["created"] = json.loads(p.read_text(encoding="utf-8")).get("created", proj["created"])
        _atomic_write(p, proj)
    return proj


def load(pid: str) -> dict[str, Any]:
    """Load a stored project; FileNotFoundError when it does not exist."""
    p = _path(pid)
    if not p.exists():
        raise FileNotFoundError(pid)
    return parse_bytes(p.read_bytes())


def delete(pid: str) -> None:
    """Delete a stored project; FileNotFoundError when it does not exist."""
    p = _path(pid)
    if not p.exists():
        raise FileNotFoundError(pid)
    p.unlink()


def list_projects() -> list[dict[str, Any]]:
    """Summaries of stored projects, newest first; unreadable files are listed with ``ok: False``."""
    out = []
    for p in sorted(_dir("projects").glob("*.json")):
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            out.append(
                {
                    "id": d.get("id", p.stem),
                    "name": d.get("name", p.stem),
                    "modified": d.get("modified"),
                    "fractal": (d.get("fractal") or {}).get("fractal"),
                    "ok": True,
                }
            )
        except (OSError, json.JSONDecodeError):
            out.append(
                {
                    "id": p.stem,
                    "name": p.stem,
                    "modified": None,
                    "fractal": None,
                    "ok": False,
                    "error": render("project_file_corrupt", "ru"),
                    "error_code": "project_file_corrupt",
                }
            )
    return sorted(out, key=lambda x: -(x["modified"] or 0))


def save_autosave(data: dict[str, Any]) -> dict[str, Any]:
    """Store the working state (single slot)."""
    proj = normalize(data)
    _atomic_write(data_dir() / "autosave.json", proj)
    return {"saved": proj["modified"], "id": proj["id"]}


def load_autosave() -> dict[str, Any] | None:
    """The autosaved working state, or None when absent or unreadable."""
    p = data_dir() / "autosave.json"
    if not p.exists():
        return None
    try:
        return parse_bytes(p.read_bytes())
    except ProjectError:
        return None


# ---------------------------------------------------------------- library


def check_collection(collection: str) -> None:
    """Raise :class:`ProjectError` for a collection name outside ``COLLECTIONS``."""
    if collection not in COLLECTIONS:
        raise ProjectError("library_unknown_collection", collection=collection)


def _lib_path(collection: str) -> Path:
    check_collection(collection)
    return _dir("library") / f"{collection}.json"


def library_list(collection: str) -> list[dict[str, Any]]:
    """Items of a library collection (empty when missing or unreadable)."""
    p = _lib_path(collection)
    if not p.exists():
        return []
    try:
        items = json.loads(p.read_text(encoding="utf-8"))
        return items if isinstance(items, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def library_put(collection: str, item: dict[str, Any]) -> dict[str, Any]:
    """Insert or replace (same id) an item at the top of a collection; returns the stored item."""
    if not isinstance(item, dict) or not str(item.get("name", "")).strip():
        raise ProjectError("library_item_no_name")
    if len(json.dumps(item, ensure_ascii=False)) > MAX_LIBRARY_ITEM_BYTES:
        raise ProjectError("library_item_too_large")
    if collection == "palettes":
        try:
            item["stops"] = validate_stops(item.get("stops") or [])
        except (ValueError, KeyError, TypeError) as exc:
            raise ProjectError("library_bad_palette", detail=exc) from exc
    item = {
        **item,
        "id": item.get("id")
        if isinstance(item.get("id"), str) and ID_RE.match(item["id"])
        else f"{collection[:3]}-{uuid.uuid4().hex[:10]}",
        "modified": time.time(),
    }
    with _LOCK:
        items = [i for i in library_list(collection) if i.get("id") != item["id"]]
        items.insert(0, item)
        if len(items) > MAX_LIBRARY_ITEMS:
            raise ProjectError("library_full", max=MAX_LIBRARY_ITEMS)
        _atomic_write(_lib_path(collection), items)
    return item


def library_delete(collection: str, item_id: str) -> None:
    """Remove an item; FileNotFoundError when the id is not in the collection."""
    with _LOCK:
        items = library_list(collection)
        rest = [i for i in items if i.get("id") != item_id]
        if len(rest) == len(items):
            raise FileNotFoundError(item_id)
        _atomic_write(_lib_path(collection), rest)
