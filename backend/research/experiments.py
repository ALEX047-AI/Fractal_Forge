"""Research Engine: reproducible measurements on fractal fields and images.

Every experiment returns its full configuration (parameters, resolution, target,
fit range, engine version) next to the numbers, so re-running the same
configuration reproduces the result exactly (all computations are
deterministic; IFS use an explicit seed).
"""

from __future__ import annotations

import base64
import csv
import hashlib
import io
import json
import math
import time
from collections.abc import Iterable
from typing import Any

import numpy as np
from PIL import Image

from .. import ENGINE_VERSION
from ..core import registry
from ..core.cancel import NEVER, CancelToken
from ..core.compute import FractalParams, compute_field
from ..core.field import Field
from ..errors import FFError
from .boxcount import algorithm_info, box_count_dimension

TARGETS = ("set", "boundary", "exterior")
TARGET_LABEL = {
    "set": "Множество (заполненная область / точки множества)",
    "boundary": "Граница множества (пиксели множества, соседствующие с дополнением)",
    "exterior": "Дополнение (точки, покинувшие область)",
}


def mask_from_field(f: Field, target: str) -> np.ndarray:
    if target == "set":
        return f.inside.copy()
    if target == "boundary":
        return f.boundary()
    if target == "exterior":
        return ~f.inside
    raise FFError("res_target")


def mask_png(mask: np.ndarray, max_side: int = 512) -> str:
    img = Image.fromarray(np.where(mask, 255, 0).astype(np.uint8), "L")
    if max(img.size) > max_side:
        k = max_side / max(img.size)
        img = img.resize((max(1, int(img.width * k)), max(1, int(img.height * k))), Image.Resampling.BOX)
    out = io.BytesIO()
    img.save(out, format="PNG")
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode()


def _config_hash(cfg: dict[str, Any]) -> str:
    return hashlib.sha256(json.dumps(cfg, sort_keys=True, default=str).encode()).hexdigest()[:16]


def reference_for(fractal: str, target: str, params: dict[str, Any] | None = None) -> dict[str, Any] | None:
    dim = registry.get(fractal).get("dimension")
    if not dim:
        return None
    if fractal == "koch" and (params or {}).get("fill") and target == "set":
        return {"value": 2.0, "formula": "2", "note": "заполненная область", "kind": "theoretical (area)"}
    key = "boundary" if target == "boundary" else "set"
    if key in dim:
        return {
            "value": dim[key],
            "formula": dim.get("formula"),
            "note": dim.get("note"),
            "kind": "theoretical (Hausdorff / similarity dimension)",
        }
    return None


def measure_fractal(  # noqa: PLR0917 - public positional signature used by the API layer
    params: dict[str, Any],
    width: int = 1024,
    height: int = 1024,
    target: str = "boundary",
    fit_min: int | None = None,
    fit_max: int | None = None,
    offsets: int = 1,
    include_mask: bool = True,
    token: CancelToken = NEVER,
) -> dict[str, Any]:
    p = FractalParams.from_dict(params)
    t0 = time.perf_counter()
    f = compute_field(p, width, height, token.child())
    mask = mask_from_field(f, target)
    res = box_count_dimension(mask, None, fit_min, fit_max, offsets)
    out = res.as_dict()
    cfg = {
        "params": p.__dict__,
        "width": width,
        "height": height,
        "target": target,
        "fit_min": fit_min,
        "fit_max": fit_max,
        "offsets": offsets,
        "engine": ENGINE_VERSION,
        "algorithm": algorithm_info(),
    }
    ref = reference_for(p.fractal, target, p.__dict__)
    if ref:
        ref["deviation"] = out["dimension"] - ref["value"]
    warnings = list(out["warnings"])
    if f.kind == "escape" and target == "set":
        warnings.append("Множество определено как «не покинули радиус за max_iter итераций» — это приближение сверху")
    if not f.meta.get("precision_ok", True):
        warnings.append("Масштаб близок к пределу точности float64: структура может быть искажена")
    out.update(
        {
            "config": cfg,
            "config_hash": _config_hash(cfg),
            "target": target,
            "target_label": TARGET_LABEL[target],
            "reference": ref,
            "warnings": warnings,
            "elapsed_ms": round((time.perf_counter() - t0) * 1000, 1),
            "mask_pixels": int(mask.sum()),
            "mask_shape": list(mask.shape),
        }
    )
    if include_mask:
        out["mask_png"] = mask_png(mask)
    return out


def resolution_study(
    params: dict[str, Any],
    resolutions: Iterable[int],
    target: str = "boundary",
    offsets: int = 1,
    token: CancelToken = NEVER,
) -> dict[str, Any]:
    rows = []
    res_list = sorted({int(r) for r in resolutions})
    if not res_list or len(res_list) > 12 or min(res_list) < 64 or max(res_list) > 4096:
        raise FFError("res_resolutions")
    for k, r in enumerate(res_list):
        m = measure_fractal(params, r, r, target, offsets=offsets, include_mask=False, token=token)
        rows.append(
            {
                "resolution": r,
                "dimension": m["dimension"],
                "r_squared": m["r_squared"],
                "ci_low": m["ci95"][0],
                "ci_high": m["ci95"][1],
                "scales": m["scales_used"],
            }
        )
        token.progress((k + 1) / len(res_list))
    p = FractalParams.from_dict(params)
    return {
        "kind": "resolution",
        "rows": rows,
        "target": target,
        "reference": reference_for(p.fractal, target),
        "config": {
            "params": p.__dict__,
            "resolutions": res_list,
            "target": target,
            "offsets": offsets,
            "engine": ENGINE_VERSION,
            "algorithm": algorithm_info(),
        },
    }


NUMERIC_PARAMS = (
    "max_iter",
    "escape_radius",
    "power",
    "c_re",
    "c_im",
    "phoenix_re",
    "phoenix_im",
    "newton_degree",
    "relax_re",
    "relax_im",
    "depth",
    "points",
    "span",
)


def sensitivity(  # noqa: PLR0917 - public positional signature used by the API layer
    params: dict[str, Any],
    name: str,
    values: Iterable[float],
    size: int = 512,
    target: str = "boundary",
    token: CancelToken = NEVER,
) -> dict[str, Any]:
    if name not in NUMERIC_PARAMS:
        raise FFError("res_sensitivity_param", name=name)
    vals = list(values)
    if not (2 <= len(vals) <= 40):
        raise FFError("res_sensitivity_values")
    rows = []
    for k, v in enumerate(vals):
        q = dict(params)
        q[name] = int(v) if name in ("max_iter", "newton_degree", "depth", "points") else float(v)
        try:
            m = measure_fractal(q, size, size, target, include_mask=False, token=token)
            rows.append(
                {
                    "value": v,
                    "dimension": m["dimension"],
                    "r_squared": m["r_squared"],
                    "ci_low": m["ci95"][0],
                    "ci_high": m["ci95"][1],
                    "fill_fraction": m["fill_fraction"],
                    "error": None,
                }
            )
        except ValueError as exc:
            rows.append(
                {
                    "value": v,
                    "dimension": None,
                    "r_squared": None,
                    "ci_low": None,
                    "ci_high": None,
                    "fill_fraction": None,
                    "error": str(exc),
                }
            )
        token.progress((k + 1) / len(vals))
    dims = [r["dimension"] for r in rows if r["dimension"] is not None]
    summary = (
        {
            "min": min(dims),
            "max": max(dims),
            "range": max(dims) - min(dims),
            "mean": float(np.mean(dims)),
            "std": float(np.std(dims)),
        }
        if dims
        else None
    )
    return {
        "kind": "sensitivity",
        "parameter": name,
        "rows": rows,
        "summary": summary,
        "target": target,
        "config": {
            "params": params,
            "parameter": name,
            "values": vals,
            "size": size,
            "target": target,
            "engine": ENGINE_VERSION,
            "algorithm": algorithm_info(),
        },
    }


def compare(
    items: list[dict[str, Any]], size: int = 768, target: str = "boundary", token: CancelToken = NEVER
) -> dict[str, Any]:
    if not (1 <= len(items) <= 8):
        raise FFError("res_compare_count")
    rows = []
    for k, it in enumerate(items):
        label = it.get("label") or it.get("fractal", "?")
        t = it.get("target", target)
        m = measure_fractal(it, size, size, t, include_mask=True, token=token)
        rows.append(
            {
                "label": label,
                "fractal": it.get("fractal"),
                "target": t,
                "dimension": m["dimension"],
                "r_squared": m["r_squared"],
                "ci_low": m["ci95"][0],
                "ci_high": m["ci95"][1],
                "fill_fraction": m["fill_fraction"],
                "reference": (m["reference"] or {}).get("value"),
                "rows": m["rows"],
                "mask_png": m["mask_png"],
            }
        )
        token.progress((k + 1) / len(items))
    return {
        "kind": "compare",
        "rows": rows,
        "config": {"items": items, "size": size, "engine": ENGINE_VERSION, "algorithm": algorithm_info()},
    }


# ------------------------------------------------------------------ images


def image_to_mask(
    data: bytes,
    threshold: float | None = None,
    invert: bool = False,
    roi: tuple[int, int, int, int] | None = None,
    max_pixels: int = 4096 * 4096,
) -> tuple[np.ndarray, dict]:
    """Decode PNG/JPEG, convert to grayscale and binarise (Otsu if no threshold)."""
    Image.MAX_IMAGE_PIXELS = max_pixels
    try:
        img = Image.open(io.BytesIO(data))
        img.verify()
        img = Image.open(io.BytesIO(data))
    except Exception as exc:
        raise FFError("res_image_invalid") from exc
    if img.format not in ("PNG", "JPEG"):
        raise FFError("res_image_format")
    if img.width * img.height > max_pixels:
        raise FFError("res_image_too_large")
    gray = np.asarray(img.convert("L"), dtype=np.float64) / 255.0
    if roi:
        x0, y0, x1, y1 = roi
        if not (0 <= x0 < x1 <= gray.shape[1] and 0 <= y0 < y1 <= gray.shape[0]):
            raise FFError("res_roi_outside")
        gray = gray[y0:y1, x0:x1]
    if threshold is None:
        threshold = otsu(gray)
    if not (0 <= threshold <= 1):
        raise FFError("res_threshold")
    mask = gray < threshold  # dark structure on light background by default
    if invert:
        mask = ~mask
    return mask, {
        "threshold": float(threshold),
        "invert": invert,
        "width": int(gray.shape[1]),
        "height": int(gray.shape[0]),
        "format": img.format,
    }


def otsu(gray: np.ndarray) -> float:
    hist, edges = np.histogram(gray, bins=256, range=(0, 1))
    p = hist.astype(float) / max(hist.sum(), 1)
    w = np.cumsum(p)
    mu = np.cumsum(p * (edges[:-1] + edges[1:]) / 2)
    mt = mu[-1]
    with np.errstate(divide="ignore", invalid="ignore"):
        sb = (mt * w - mu) ** 2 / (w * (1 - w))
    sb[~np.isfinite(sb)] = 0
    # several thresholds may separate the classes equally well (e.g. a binary image):
    # take the middle of that plateau instead of its first edge
    best = np.flatnonzero(sb >= sb.max() * (1 - 1e-12))
    return float((edges[best[0]] + edges[best[-1] + 1]) / 2)


def measure_image(  # noqa: PLR0917 - public positional signature used by the API layer
    data: bytes,
    threshold: float | None = None,
    invert: bool = False,
    roi: tuple[int, int, int, int] | None = None,
    target: str = "set",
    fit_min: int | None = None,
    fit_max: int | None = None,
    offsets: int = 1,
) -> dict[str, Any]:
    mask, meta = image_to_mask(data, threshold, invert, roi)
    if target == "boundary":
        f = Field("mask", np.zeros(mask.shape, np.float32), mask)
        mask = f.boundary()
    res = box_count_dimension(mask, None, fit_min, fit_max, offsets).as_dict()
    res.update(
        {
            "image": meta,
            "target": target,
            "mask_png": mask_png(mask),
            "config": {
                "threshold": meta["threshold"],
                "invert": invert,
                "roi": roi,
                "target": target,
                "fit_min": fit_min,
                "fit_max": fit_max,
                "offsets": offsets,
                "sha256": hashlib.sha256(data).hexdigest(),
                "engine": ENGINE_VERSION,
                "algorithm": algorithm_info(),
            },
        }
    )
    res["warnings"].append(
        "Для изображений результат — оценка размерности выбранной бинарной структуры, "
        "она зависит от порога, ROI и разрешения"
    )
    return res


# ------------------------------------------------------------------ CSV


def to_csv(rows: list[dict[str, Any]], columns: list[str] | None = None, meta: dict[str, Any] | None = None) -> str:
    out = io.StringIO()
    if meta:
        for k, v in meta.items():
            out.write(f"# {k}: {json.dumps(v, ensure_ascii=False, default=str)}\n")
    if not rows:
        return out.getvalue()
    cols = columns or [k for k in rows[0] if not k.endswith("_png") and k != "rows"]
    w = csv.DictWriter(out, fieldnames=cols, extrasaction="ignore", lineterminator="\n")
    w.writeheader()
    for r in rows:
        w.writerow(
            {
                k: ("" if r.get(k) is None else (f"{r[k]:.10g}" if isinstance(r.get(k), float) else r.get(k)))
                for k in cols
            }
        )
    return out.getvalue()


def _finite(x: Any) -> Any:
    return None if isinstance(x, float) and not math.isfinite(x) else x
