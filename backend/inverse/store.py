"""Saved Inverse Fractal Design experiments (``data/inverse/<id>.json``)."""

from __future__ import annotations

import csv
import io
import json
import re
import time
import uuid
from pathlib import Path
from typing import Any

from .. import ENGINE_VERSION
from ..config import data_dir
from ..errors import FFError
from .search import ALGORITHM_NAME, ALGORITHM_VERSION

MAX_BYTES = 24 * 1024 * 1024
_ID = re.compile(r"^[0-9a-f]{12}$")
SCHEMA = "fractalforge.inverse.v1"


def _dir() -> Path:
    d = data_dir() / "inverse"
    d.mkdir(parents=True, exist_ok=True)
    return d


def _path(eid: str) -> Path:
    if not _ID.match(eid or ""):
        raise FileNotFoundError(eid)
    return _dir() / f"{eid}.json"


def _summary(doc: dict[str, Any]) -> dict[str, Any]:
    cands = (doc.get("result") or {}).get("candidates") or []
    best = cands[0] if cands else {}
    return {
        "id": doc["id"],
        "name": doc.get("name", ""),
        "created": doc.get("created"),
        "best_family": best.get("family"),
        "best_formula": best.get("formula"),
        "best_iou": (best.get("metrics") or {}).get("iou"),
    }


def save(doc: dict[str, Any]) -> dict[str, Any]:
    name = str(doc.get("name") or "").strip()[:120]
    if not name:
        raise FFError("inv_exp_name")
    if not doc.get("target"):
        raise FFError("inv_exp_no_target")
    eid = uuid.uuid4().hex[:12]
    out = {
        "schema": SCHEMA,
        "id": eid,
        "name": name,
        "created": time.time(),
        **{k: doc.get(k) for k in ("target", "roi", "protected", "source", "view", "settings", "result")},
    }
    # the procedure that produced the stored result (older results without the field: unknown)
    res = doc.get("result") or {}
    out["algorithm"] = res.get("algorithm")
    out["engine_version"] = res.get("engine_version")
    out["saved_with"] = {"algorithm": {"name": ALGORITHM_NAME, "version": ALGORITHM_VERSION}, "engine": ENGINE_VERSION}
    raw = json.dumps(out, ensure_ascii=False)
    if len(raw.encode("utf-8")) > MAX_BYTES:
        raise FFError("inv_exp_too_large")
    _path(eid).write_text(raw, encoding="utf-8")
    return _summary(out)


def load(eid: str) -> dict[str, Any]:
    p = _path(eid)
    if not p.exists():
        raise FileNotFoundError(eid)
    return json.loads(p.read_text(encoding="utf-8"))


def delete(eid: str) -> None:
    p = _path(eid)
    if not p.exists():
        raise FileNotFoundError(eid)
    p.unlink()


def list_all() -> list[dict[str, Any]]:
    out = []
    for p in _dir().glob("*.json"):
        try:
            out.append(_summary(json.loads(p.read_text(encoding="utf-8"))))
        except (OSError, ValueError, KeyError):
            continue
    return sorted(out, key=lambda d: d.get("created") or 0, reverse=True)


METRIC_COLS = [
    "iou",
    "dice",
    "pixel_accuracy",
    "normalized_error",
    "boundary_mean_px",
    "boundary_hd95_px",
    "ssim",
    "roi_error",
    "outside_error",
    "protected_error",
]


def candidates_csv(result: dict[str, Any]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(
        ["rank", "family", "formula", "loss", "complexity", "free_params", *METRIC_COLS, "algorithm", "engine_version"]
    )
    algo = result.get("algorithm") or {}
    algo_text = f"{algo.get('name')} {algo.get('version')}" if algo else ""
    for c in result.get("candidates") or []:
        m = c.get("metrics") or {}
        w.writerow(
            [
                c.get("rank"),
                c.get("family"),
                c.get("formula"),
                c.get("loss"),
                c.get("complexity"),
                json.dumps(c.get("free") or {}, ensure_ascii=False),
                *["" if m.get(k) is None else m.get(k) for k in METRIC_COLS],
                algo_text,
                result.get("engine_version") or "",
            ]
        )
    return buf.getvalue()
