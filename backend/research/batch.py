"""Batch analysis of uploaded images with shared processing parameters.

Every image goes through the same deterministic pipeline

    bytes → Pillow decode (validated, bomb-safe) → grayscale [0, 1]
          → binarisation (Otsu or fixed threshold, optional inversion)
          → optional raster boundary → box-counting (backend.research.boxcount)

so re-running it on the same bytes with the same :class:`BatchParams` gives
bit-identical masks and dimension estimates (used by the research store to
verify saved studies).  The numbers are *estimates*; per-image warnings name
the known sources of bias (see docs/SCIENTIFIC_VALIDATION_RESEARCH.md).
"""

from __future__ import annotations

import hashlib
import io
import math
import re
import unicodedata
import warnings as _warnings
from collections.abc import Callable
from dataclasses import asdict, dataclass
from typing import Any

import numpy as np
from PIL import Image
from scipy.stats import t as student_t
from scipy.stats import ttest_ind

from .. import ENGINE_VERSION
from ..core.cancel import NEVER, CancelToken
from ..errors import FFError
from .boxcount import algorithm_info, box_count_dimension, linear_fit
from .experiments import mask_png, otsu

ALLOWED_FORMATS = ("PNG", "JPEG", "BMP", "TIFF")
FORMAT_EXT = {"PNG": "png", "JPEG": "jpg", "BMP": "bmp", "TIFF": "tif"}
MAX_BATCH_FILES = 24
MIN_SIDE = 16
LOSSY_FORMATS = ("JPEG",)

# thresholds for extra warnings; chosen from docs/SCIENTIFIC_VALIDATION_RESEARCH.md
ISOLATED_WARN_FRACTION = 0.01
LOW_RES_SIDE = 512


class ImageRejected(FFError):  # noqa: N818 - public name kept for callers
    """An uploaded file is not an acceptable image (HTTP 415; the reason is the message code)."""

    def __init__(self, code: str, **params: Any) -> None:
        super().__init__(code, status=415, **params)


@dataclass(frozen=True)
class BatchParams:
    threshold_mode: str = "otsu"  # "otsu" | "fixed"
    threshold: float | None = None  # used when threshold_mode == "fixed", 0..1
    invert: bool = False  # False: dark structure on light background
    target: str = "set"  # "set" | "boundary"
    fit_min: int | None = None  # px; None → recommended range 2 … min(W, H)/8
    fit_max: int | None = None
    offsets: int = 1  # grid offsets (min count over shifts)

    def validate(self) -> BatchParams:
        if self.threshold_mode not in ("otsu", "fixed"):
            raise FFError("res_batch_mode")
        if self.threshold_mode == "fixed" and (
            self.threshold is None
            or not (0.0 < float(self.threshold) < 1.0)
            or not math.isfinite(float(self.threshold))
        ):
            raise FFError("res_batch_threshold")
        if self.target not in ("set", "boundary"):
            raise FFError("res_batch_target")
        for v in (self.fit_min, self.fit_max):
            if v is not None and not (1 <= int(v) <= 8192):
                raise FFError("res_fit_bounds")
        if self.fit_min and self.fit_max and self.fit_min >= self.fit_max:
            raise FFError("res_fit_order")
        if not (1 <= int(self.offsets) <= 8):
            raise FFError("res_offsets")
        return self

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> BatchParams:
        thr = d.get("threshold")
        return cls(
            threshold_mode=str(d.get("threshold_mode", "otsu")),
            threshold=None if thr is None else float(thr),
            invert=bool(d.get("invert", False)),
            target=str(d.get("target", "set")),
            fit_min=None if d.get("fit_min") in (None, 0) else int(d["fit_min"]),
            fit_max=None if d.get("fit_max") in (None, 0) else int(d["fit_max"]),
            offsets=int(d.get("offsets", 1)),
        ).validate()

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


# ------------------------------------------------------------------ input hygiene

_UNSAFE = re.compile(r"[^\w.\- ()\[\]+,]+", re.UNICODE)


def safe_label(name: str | None, index: int) -> str:
    """Display label derived from a client file name. Never used as a path.

    Directory components (``/``, ``\\``, ``..``), control characters and other
    unusual symbols are removed; the result is at most 80 characters.
    """
    raw = unicodedata.normalize("NFC", str(name or ""))
    raw = raw.replace("\\", "/").split("/")[-1]
    raw = "".join(ch for ch in raw if unicodedata.category(ch)[0] != "C")
    raw = _UNSAFE.sub("_", raw).strip(" ._")
    raw = re.sub(r"\.{2,}", ".", raw)
    return raw[:80] or f"image-{index + 1}"


def precheck_image(raw: bytes, max_bytes: int, max_pixels: int) -> dict[str, Any]:
    """Header-only validation (no pixel data is decompressed).

    Rejects: empty / oversized files, non-images, formats outside
    ``ALLOWED_FORMATS``, images whose *declared* size exceeds ``max_pixels``
    (decompression-bomb protection), tiny and multi-frame images.
    """
    if not raw:
        raise ImageRejected("res_image_empty_file")
    if len(raw) > max_bytes:
        raise ImageRejected("res_image_file_too_large", mb=max_bytes // (1024 * 1024))
    with _warnings.catch_warnings():
        _warnings.simplefilter("error", Image.DecompressionBombWarning)
        try:
            with Image.open(io.BytesIO(raw)) as img:
                fmt = img.format
                w, h = img.size
                frames = getattr(img, "n_frames", 1)
        except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
            raise ImageRejected("res_image_bomb") from exc
        except Exception as exc:
            raise ImageRejected("res_image_unreadable") from exc
    if fmt not in ALLOWED_FORMATS:
        raise ImageRejected("res_image_unsupported", format=fmt or "?", allowed=", ".join(ALLOWED_FORMATS))
    if w * h > max_pixels:
        raise ImageRejected("res_image_pixels", width=w, height=h, limit=max_pixels)
    if min(w, h) < MIN_SIDE:
        raise ImageRejected("res_image_too_small", side=MIN_SIDE)
    if frames > 1:
        raise ImageRejected("res_image_multiframe")
    return {"format": fmt, "width": int(w), "height": int(h)}


def decode_image(raw: bytes, max_bytes: int, max_pixels: int) -> tuple[np.ndarray, dict[str, Any]]:
    """Validate (:func:`precheck_image`) and decode an image into grayscale float64 in [0, 1]."""
    info = precheck_image(raw, max_bytes, max_pixels)
    with _warnings.catch_warnings():
        _warnings.simplefilter("error", Image.DecompressionBombWarning)
        try:
            img = Image.open(io.BytesIO(raw))
            img.verify()
            img = Image.open(io.BytesIO(raw))
            img.load()
        except (Image.DecompressionBombError, Image.DecompressionBombWarning) as exc:
            raise ImageRejected("res_image_bomb") from exc
        except Exception as exc:
            raise ImageRejected("res_image_truncated") from exc
    gray = to_gray(img)
    meta = {**info, "mode": img.mode, "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}
    return gray, meta


def to_gray(img: Image.Image) -> np.ndarray:
    """Deterministic grayscale conversion; transparent pixels are composited on white."""
    if img.mode in ("I;16", "I;16B", "I;16L", "I;16N"):
        return np.clip(np.asarray(img, dtype=np.float64) / 65535.0, 0.0, 1.0)
    if img.mode in ("I", "F"):
        a = np.asarray(img, dtype=np.float64)
        hi = 65535.0 if a.max() > 255 else 255.0
        return np.clip(a / hi, 0.0, 1.0)
    if img.mode == "P":
        img = img.convert("RGBA")
    if img.mode in ("RGBA", "LA", "PA") or "transparency" in img.info:
        rgba = img.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        img = Image.alpha_composite(bg, rgba)
    return np.asarray(img.convert("L"), dtype=np.float64) / 255.0


# ------------------------------------------------------------------ pipeline


def boundary_of(mask: np.ndarray) -> np.ndarray:
    """Raster boundary: set pixels with a 4-neighbour outside the set (as in core.field)."""
    pad = np.pad(mask, 1, constant_values=False)
    interior = pad[1:-1, 1:-1] & pad[:-2, 1:-1] & pad[2:, 1:-1] & pad[1:-1, :-2] & pad[1:-1, 2:]
    return mask & ~interior


def binarise(gray: np.ndarray, params: BatchParams) -> tuple[np.ndarray, float]:
    thr = otsu(gray) if params.threshold_mode == "otsu" else float(params.threshold)  # type: ignore[arg-type]
    mask = gray < thr
    if params.invert:
        mask = ~mask
    if params.target == "boundary":
        mask = boundary_of(mask)
    return mask, float(thr)


def isolated_fraction(mask: np.ndarray) -> float:
    """Share of mask pixels without any 8-neighbour in the mask (a salt-noise indicator)."""
    n = int(mask.sum())
    if n == 0:
        return 0.0
    pad = np.pad(mask, 1, constant_values=False)
    neigh = np.zeros(mask.shape, dtype=np.uint8)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dy or dx:
                neigh += pad[1 + dy : 1 + dy + mask.shape[0], 1 + dx : 1 + dx + mask.shape[1]]
    return float((mask & (neigh == 0)).sum() / n)


def mask_sha256(mask: np.ndarray) -> str:
    m = np.ascontiguousarray(mask, dtype=bool)
    return hashlib.sha256(np.array(m.shape, dtype=np.int64).tobytes() + np.packbits(m).tobytes()).hexdigest()


def measure_mask(mask: np.ndarray, params: BatchParams) -> dict[str, Any]:
    """Box-counting of one binary mask with the shared fit settings."""
    res = box_count_dimension(mask, None, params.fit_min, params.fit_max, params.offsets).as_dict()
    warns = list(res["warnings"])
    if max(mask.shape) >= 256 and min(mask.shape) < LOW_RES_SIDE:
        warns.append(
            f"Разрешение ниже {LOW_RES_SIDE} px: по исследованию валидации оценка заметно занижена "
            "для множеств меры нуль"
        )
    iso = isolated_fraction(mask)
    if iso > ISOLATED_WARN_FRACTION:
        warns.append(
            f"Изолированные пиксели: {iso * 100:.1f} % маски — это может быть шум (он смещает D) "
            "или собственная структура типа «пыли»; проверьте маску"
        )
    res["warnings"] = warns
    res["isolated_fraction"] = iso
    return res


def analyse_image(
    raw: bytes, params: BatchParams, max_bytes: int, max_pixels: int
) -> tuple[dict[str, Any], np.ndarray]:
    gray, meta = decode_image(raw, max_bytes, max_pixels)
    mask, thr = binarise(gray, params)
    if not mask.any():
        raise FFError("res_binary_empty")
    if mask.all():
        raise FFError("res_binary_full")
    res = measure_mask(mask, params)
    if meta["format"] in LOSSY_FORMATS:
        res["warnings"].append("JPEG — сжатие с потерями: артефакты у краёв меняют маску и смещают оценку")
    res.update(
        {
            "image": meta,
            "threshold_used": thr,
            "mask_sha256": mask_sha256(mask),
            "mask_pixels": int(mask.sum()),
            "mask_shape": list(mask.shape),
        }
    )
    return res, mask


# ------------------------------------------------------------------ aggregate statistics


def aggregate(dims: list[float]) -> dict[str, Any] | None:
    """Descriptive statistics of per-image estimates (no claim of a common 'true' D)."""
    if not dims:
        return None
    a = np.asarray(dims, dtype=float)
    n = len(a)
    out: dict[str, Any] = {
        "n": n,
        "mean": float(a.mean()),
        "median": float(np.median(a)),
        "min": float(a.min()),
        "max": float(a.max()),
        "range": float(a.max() - a.min()),
    }
    if n >= 2:
        sd = float(a.std(ddof=1))
        sem = sd / math.sqrt(n)
        q = float(student_t.ppf(0.975, n - 1))
        out.update({"std": sd, "sem": sem, "mean_ci95": [out["mean"] - q * sem, out["mean"] + q * sem]})
    else:
        out.update({"std": None, "sem": None, "mean_ci95": None})
    return out


def compact_result(res: dict[str, Any]) -> dict[str, Any]:
    """Numbers kept per image (no images): D, CI, R², log-log points, warnings."""
    keys = (
        "dimension",
        "intercept",
        "r_squared",
        "stderr",
        "ci95",
        "rows",
        "fit_range",
        "scales_used",
        "fill_fraction",
        "warnings",
        "method",
        "isolated_fraction",
        "threshold_used",
        "mask_sha256",
        "mask_pixels",
        "mask_shape",
        "image",
    )
    return {k: res.get(k) for k in keys}


def run_batch(  # noqa: PLR0917 - public positional signature used by the API layer
    items: list[tuple[str, bytes]],
    params: BatchParams,
    max_bytes: int,
    max_pixels: int,
    token: CancelToken = NEVER,
    on_mask: Callable[[int, bytes, np.ndarray, dict[str, Any]], None] | None = None,
) -> dict[str, Any]:
    """Analyse ``items`` = [(label, bytes)] one by one (progress, cancellation).

    A failing image is reported in its row (``error``) and does not stop the batch.
    ``on_mask(index, raw, mask, result)`` lets the caller persist inputs and masks.
    """
    params.validate()
    if not (1 <= len(items) <= MAX_BATCH_FILES):
        raise FFError("res_batch_count", max=MAX_BATCH_FILES)
    rows: list[dict[str, Any]] = []
    for k, (label, raw) in enumerate(items):
        token.check()
        row: dict[str, Any] = {"index": k, "label": label}
        try:
            res, mask = analyse_image(raw, params, max_bytes, max_pixels)
            row.update(compact_result(res))
            row["mask_png"] = mask_png(mask, 256)
            row["error"] = None
            if on_mask:
                on_mask(k, raw, mask, row)
        except ValueError as exc:
            row.update(
                {
                    "dimension": None,
                    "error": str(exc),
                    "warnings": [],
                    "error_code": getattr(exc, "code", None),
                    "error_params": getattr(exc, "params", None),
                }
            )
        rows.append(row)
        token.progress((k + 1) / len(items))
    ok = [r for r in rows if r.get("error") is None]
    return {
        "kind": "batch",
        "rows": rows,
        "aggregate": aggregate([r["dimension"] for r in ok]),
        "failed": len(rows) - len(ok),
        "params": params.as_dict(),
        "engine": ENGINE_VERSION,
        "algorithm": algorithm_info(),
    }


# ------------------------------------------------------------------ comparison helpers


def pooled_curve(rows_per_image: list[list[dict[str, Any]]]) -> dict[str, Any] | None:
    """Mean log N(s) over images for box sizes present in every image.

    A scale is 'in fit' when it was used in the fit of every image. The slope of
    the mean curve is an additional summary, not a replacement for per-image D.
    """
    if not rows_per_image:
        return None
    common = set.intersection(*[{r["box_size"] for r in rows} for rows in rows_per_image])
    if not common:
        return None
    out = []
    for s in sorted(common):
        pts = [next(r for r in rows if r["box_size"] == s) for rows in rows_per_image]
        out.append(
            {
                "box_size": s,
                "count": round(float(np.exp(np.mean([p["log_count"] for p in pts])))),
                "log_inv_size": math.log(1.0 / s),
                "log_count": float(np.mean([p["log_count"] for p in pts])),
                "used_in_fit": all(p["used_in_fit"] for p in pts),
                "local_slope": None,
            }
        )
    fit = [r for r in out if r["used_in_fit"]]
    dim = inter = None
    if len(fit) >= 3:
        slope, intercept, _, _, _ = linear_fit(
            np.array([r["log_inv_size"] for r in fit]), np.array([r["log_count"] for r in fit])
        )
        dim, inter = float(slope), float(intercept)
    return {"rows": out, "dimension": dim, "intercept": inter}


def welch_p(a: list[float], b: list[float]) -> float | None:
    """Two-sided Welch t-test p-value for mean(a) == mean(b); None when undefined."""
    if len(a) < 2 or len(b) < 2:
        return None
    p = float(ttest_ind(a, b, equal_var=False).pvalue)
    return p if math.isfinite(p) else None
