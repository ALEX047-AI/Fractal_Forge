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
from ..core.compute import FractalParams
from ..core import registry
from ..render.palettes import validate_stops

SCHEMA = "fractalforge.project.v2"
SUPPORTED = ("fractalforge.project.v1", SCHEMA)
MAX_PROJECT_BYTES = 8 * 1024 * 1024
ID_RE = re.compile(r"^[a-z0-9][a-z0-9-]{3,63}$")
LIST_KEYS = ("bookmarks", "formulas", "palettes", "experiments", "discoveries")
COLLECTIONS = ("formulas", "palettes", "favorites", "experiments", "discoveries", "bookmarks")
_LOCK = threading.Lock()


class ProjectError(ValueError):
    pass


def _dir(name: str) -> Path:
    d = data_dir() / name
    d.mkdir(parents=True, exist_ok=True)
    return d


def _atomic_write(path: Path, data: Any) -> None:
    text = json.dumps(data, ensure_ascii=False, indent=2)
    if len(text.encode()) > MAX_PROJECT_BYTES:
        raise ProjectError("Проект превышает 8 МБ")
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-", suffix=".json")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def new_id() -> str:
    return "p-" + uuid.uuid4().hex[:12]


def _clean_params(d: dict[str, Any]) -> dict[str, Any]:
    p = FractalParams.from_dict(d)
    try:
        p.validate()
    except ValueError as exc:
        raise ProjectError(f"Некорректные параметры фрактала: {exc}") from exc
    return {k: v for k, v in p.__dict__.items()}


def _clean_color(d: dict[str, Any]) -> dict[str, Any]:
    out = {k: v for k, v in d.items() if k in ("palette", "stops", "interpolation", "color_mode", "color_density",
                                                "color_offset", "contrast", "invert", "interior_color")}
    if out.get("stops"):
        try:
            out["stops"] = validate_stops(out["stops"])
        except (ValueError, KeyError, TypeError) as exc:
            raise ProjectError(f"Некорректная палитра проекта: {exc}") from exc
    return out


def migrate(data: Any) -> dict[str, Any]:
    if not isinstance(data, dict):
        raise ProjectError("Файл проекта должен содержать JSON-объект")
    version = data.get("schema_version")
    if version is None and isinstance(data.get("view"), dict):
        # Base44 prototype export
        v = data["view"]
        fam = {"burningship": "burningship"}.get(v.get("type"), v.get("type", "mandelbrot"))
        if fam not in registry.BY_ID:
            fam = "mandelbrot"
        zoom = float(v.get("zoom", 1) or 1)
        params = {"fractal": fam, "center_x": float(v.get("centerX", -0.6)), "center_y": float(v.get("centerY", 0)),
                  "span": 3.4 / zoom, "max_iter": int(v.get("maxIter", 240)), "escape_radius": float(v.get("escape", 4)),
                  "power": float(v.get("power", 3) if fam == "multibrot" else 3), "c_re": float(v.get("juliaRe", -0.4)),
                  "c_im": float(v.get("juliaIm", 0.6)), "depth": int(v.get("geometricDepth", 7))}
        return {"schema_version": SCHEMA, "name": data.get("name", "Импорт Base44"), "fractal": params,
                "color": {"palette": data.get("paletteId", "cosmic"), "color_offset": float(v.get("offset", 0)) % 1,
                          "invert": bool(v.get("invert", False)), "interior_color": v.get("interior", "#070a12")},
                "migrated_from": "base44-prototype"}
    if version == "fractalforge.project.v1":
        r = data.get("render")
        if not isinstance(r, dict):
            raise ProjectError("Проект v1 не содержит раздела render")
        params = {"fractal": r.get("model", "mandelbrot"), "center_x": r.get("center_x", -0.5),
                  "center_y": r.get("center_y", 0.0), "span": r.get("span", 3.2), "max_iter": r.get("max_iter", 150),
                  "c_re": r.get("c_real", -0.7), "c_im": r.get("c_imag", 0.27015), "escape_radius": 2.0}
        return {"schema_version": SCHEMA, "name": data.get("name", "Проект MVP"), "fractal": params,
                "color": {"palette": r.get("palette", "ocean")},
                "output": {"width": r.get("width", 800), "height": r.get("height", 600)},
                "migrated_from": "fractalforge.project.v1"}
    if version == SCHEMA:
        return data
    raise ProjectError(f"Неподдерживаемая версия формата проекта: {version!r}. "
                       f"Поддерживаются: {', '.join(SUPPORTED)}")


def normalize(data: Any) -> dict[str, Any]:
    d = migrate(data)
    name = str(d.get("name") or "Без названия").strip()[:120]
    if not isinstance(d.get("fractal", {}), dict) or not isinstance(d.get("color", {}), dict):
        raise ProjectError("Разделы fractal и color должны быть объектами")
    out: dict[str, Any] = {
        "schema_version": SCHEMA, "app_version": __version__, "engine_version": ENGINE_VERSION,
        "id": d.get("id") if isinstance(d.get("id"), str) and ID_RE.match(d.get("id", "")) else new_id(),
        "name": name, "created": float(d.get("created") or time.time()), "modified": time.time(),
        "fractal": _clean_params(d.get("fractal", {})), "color": _clean_color(d.get("color", {})),
    }
    for k in LIST_KEYS:
        v = d.get(k, [])
        if not isinstance(v, list):
            raise ProjectError(f"Раздел {k} должен быть списком")
        if len(v) > 500:
            raise ProjectError(f"Раздел {k} слишком велик")
        out[k] = v
    for k in ("animation", "studio3d", "output"):
        v = d.get(k, {})
        if not isinstance(v, dict):
            raise ProjectError(f"Раздел {k} должен быть объектом")
        out[k] = v
    out["notes"] = str(d.get("notes", ""))[:20000]
    if "migrated_from" in d:
        out["migrated_from"] = d["migrated_from"]
    return out


def parse_bytes(raw: bytes) -> dict[str, Any]:
    if len(raw) > MAX_PROJECT_BYTES:
        raise ProjectError("Файл проекта превышает 8 МБ")
    try:
        data = json.loads(raw.decode("utf-8-sig"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ProjectError(f"Файл повреждён или не является JSON: {exc}") from exc
    return normalize(data)


def _path(pid: str) -> Path:
    if not ID_RE.match(pid):
        raise ProjectError("Некорректный идентификатор проекта")
    return _dir("projects") / f"{pid}.json"


def save(data: dict[str, Any]) -> dict[str, Any]:
    proj = normalize(data)
    with _LOCK:
        p = _path(proj["id"])
        if p.exists():
            try:
                proj["created"] = json.loads(p.read_text(encoding="utf-8")).get("created", proj["created"])
            except (OSError, json.JSONDecodeError):
                pass
        _atomic_write(p, proj)
    return proj


def load(pid: str) -> dict[str, Any]:
    p = _path(pid)
    if not p.exists():
        raise FileNotFoundError(pid)
    return parse_bytes(p.read_bytes())


def delete(pid: str) -> None:
    p = _path(pid)
    if not p.exists():
        raise FileNotFoundError(pid)
    p.unlink()


def list_projects() -> list[dict[str, Any]]:
    out = []
    for p in sorted(_dir("projects").glob("*.json")):
        try:
            d = json.loads(p.read_text(encoding="utf-8"))
            out.append({"id": d.get("id", p.stem), "name": d.get("name", p.stem), "modified": d.get("modified"),
                        "fractal": (d.get("fractal") or {}).get("fractal"), "ok": True})
        except (OSError, json.JSONDecodeError):
            out.append({"id": p.stem, "name": p.stem, "modified": None, "fractal": None, "ok": False,
                        "error": "Файл повреждён"})
    return sorted(out, key=lambda x: -(x["modified"] or 0))


def save_autosave(data: dict[str, Any]) -> dict[str, Any]:
    proj = normalize(data)
    _atomic_write(data_dir() / "autosave.json", proj)
    return {"saved": proj["modified"], "id": proj["id"]}


def load_autosave() -> dict[str, Any] | None:
    p = data_dir() / "autosave.json"
    if not p.exists():
        return None
    try:
        return parse_bytes(p.read_bytes())
    except ProjectError:
        return None


# ---------------------------------------------------------------- library

def _lib_path(collection: str) -> Path:
    if collection not in COLLECTIONS:
        raise ProjectError(f"Неизвестная коллекция: {collection}")
    return _dir("library") / f"{collection}.json"


def library_list(collection: str) -> list[dict[str, Any]]:
    p = _lib_path(collection)
    if not p.exists():
        return []
    try:
        items = json.loads(p.read_text(encoding="utf-8"))
        return items if isinstance(items, list) else []
    except (OSError, json.JSONDecodeError):
        return []


def library_put(collection: str, item: dict[str, Any]) -> dict[str, Any]:
    if not isinstance(item, dict) or not str(item.get("name", "")).strip():
        raise ProjectError("Элемент библиотеки должен иметь непустое поле name")
    if len(json.dumps(item, ensure_ascii=False)) > 512 * 1024:
        raise ProjectError("Элемент библиотеки слишком большой")
    if collection == "palettes":
        try:
            item["stops"] = validate_stops(item.get("stops") or [])
        except (ValueError, KeyError, TypeError) as exc:
            raise ProjectError(f"Некорректная палитра: {exc}") from exc
    item = {**item, "id": item.get("id") if isinstance(item.get("id"), str) and ID_RE.match(item["id"]) else
            f"{collection[:3]}-{uuid.uuid4().hex[:10]}", "modified": time.time()}
    with _LOCK:
        items = [i for i in library_list(collection) if i.get("id") != item["id"]]
        items.insert(0, item)
        if len(items) > 1000:
            raise ProjectError("Коллекция переполнена (1000 элементов)")
        _atomic_write(_lib_path(collection), items)
    return item


def library_delete(collection: str, item_id: str) -> None:
    with _LOCK:
        items = library_list(collection)
        rest = [i for i in items if i.get("id") != item_id]
        if len(rest) == len(items):
            raise FileNotFoundError(item_id)
        _atomic_write(_lib_path(collection), rest)
