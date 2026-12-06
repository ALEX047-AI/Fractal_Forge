"""Endpoints supporting the browser GPU (WebGL) renderer of 2D escape-time fractals.

The browser shader colours pixels itself, so it needs exactly the palette lookup
table the server uses (``render.palettes.build_lut``), and — for validation — the
raw server field (escape iteration per pixel) to compare against.  The server
remains the reference implementation; nothing here changes the mathematics.
"""
from __future__ import annotations

import json
import math
import time
from typing import Any, Literal, Optional

import numpy as np
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict, Field

from ..config import LIMITS
from ..core import registry
from ..core.cancel import CancelToken
from ..core.compute import FractalParams, compute_field
from ..render.palettes import LUT_SIZE, build_lut, resolve
from . import schemas as S
from .routes import run_cancellable

router = APIRouter(prefix="/api")

#: families the browser shader implements (same formulas as core/escape.py)
GPU_FAMILIES = ("mandelbrot", "julia", "burningship", "multibrot", "multijulia", "tricorn", "phoenix")


class LutIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    palette: str = Field("cosmic", max_length=64)
    stops: Optional[list[S.Stop]] = Field(None, max_length=64)
    interpolation: Literal["linear", "smooth", "step"] = "linear"


def _lut_payload(palette: str, stops: Optional[list[dict[str, Any]]], interpolation: str) -> dict[str, Any]:
    try:
        lut = build_lut(resolve(palette, stops), interpolation)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return {"size": int(lut.shape[0]), "interpolation": interpolation, "rgb": lut.astype(np.uint8).tobytes().hex()}


@router.get("/gpu/info")
def gpu_info() -> dict[str, Any]:
    return {"families": list(GPU_FAMILIES), "lut_size": LUT_SIZE, "max_iter": LIMITS.max_iter,
            "color_modes": ["cyclic", "normalized", "log"]}


@router.get("/gpu/lut")
def gpu_lut_get(palette: str = "cosmic", interpolation: Literal["linear", "smooth", "step"] = "linear") -> dict[str, Any]:
    """Lookup table of a built-in palette: ``size`` × RGB bytes as a hex string."""
    return _lut_payload(palette, None, interpolation)


@router.post("/gpu/lut")
def gpu_lut_post(req: LutIn) -> dict[str, Any]:
    """Lookup table of a built-in or custom (``stops``) palette — identical to the server's colouring LUT."""
    return _lut_payload(req.palette, [s.model_dump() for s in req.stops] if req.stops else None, req.interpolation)


class FieldIn(S.FractalIn):
    width: int = Field(320, ge=8, le=2560)
    height: int = Field(200, ge=8, le=1600)


@router.post("/gpu/field")
async def gpu_field(req: FieldIn, request: Request) -> Response:
    """Raw reference field for validation: little-endian float32 (H×W, row 0 = top), NaN = inside.

    With ``smooth=false`` the value is the integer escape iteration, which is what the
    browser compares its own escape class against.  The cache is bypassed so that
    ``X-FF-Stats.compute_ms`` measures a real computation.
    """
    if registry.kind_of(req.fractal) != "escape" or req.fractal == "formula":
        raise HTTPException(422, "Эталонное поле доступно для escape-time семейств")
    if req.width * req.height * req.max_iter > LIMITS.max_work * 4:
        raise HTTPException(422, "Слишком большой объём вычислений")

    def work(tok: CancelToken) -> tuple[bytes, dict[str, Any]]:
        p = FractalParams.from_dict({k: v for k, v in req.model_dump().items() if k in S.FractalIn.model_fields})
        t0 = time.perf_counter()
        f = compute_field(p, req.width, req.height, tok)
        ms = (time.perf_counter() - t0) * 1000
        val = f.value.astype("<f4")
        val[f.inside] = np.nan
        stats = {"compute_ms": round(ms, 1), "width": req.width, "height": req.height,
                 "engine": f.meta.get("engine"), "inside_fraction": round(float(f.inside.mean()), 6)}
        return np.ascontiguousarray(val).tobytes(), stats

    try:
        data, stats = await run_cancellable(request, work)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not math.isfinite(stats["compute_ms"]):  # pragma: no cover
        stats["compute_ms"] = 0.0
    return Response(data, media_type="application/octet-stream",
                    headers={"X-FF-Stats": json.dumps(stats), "Cache-Control": "no-store"})
