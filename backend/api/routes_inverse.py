"""Inverse Fractal Design endpoints (contract: docs/INVERSE_API_CONTRACT.md)."""

from __future__ import annotations

from typing import Any, Literal

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, ConfigDict, Field

from ..config import LIMITS
from ..core.compute import FractalParams
from ..errors import FFError
from ..inverse import families, store
from ..inverse.benchmark import run_benchmark
from ..inverse.discovery import FAST_FAMILIES, run_discovery
from ..inverse.masks import (
    MAX_MASK_SIDE,
    decode_mask,
    diff_image,
    encode_mask,
    encode_rgb,
    mask_from_image,
    mask_from_params,
)
from ..inverse.metrics import all_metrics
from ..inverse.objective import DEFAULT_WEIGHTS, Problem
from ..inverse.search import METHODS, run_inverse
from ..jobs import JOBS, Job

router = APIRouter(prefix="/api/inverse", tags=["inverse"])

Side = Field(..., ge=8, le=MAX_MASK_SIDE)


class View(BaseModel):
    model_config = ConfigDict(extra="forbid")
    center_x: float = 0.0
    center_y: float = 0.0
    span: float = Field(3.2, gt=0)
    rotation: float = 0.0


class Weights(BaseModel):
    model_config = ConfigDict(extra="forbid")
    roi: float = Field(DEFAULT_WEIGHTS["roi"], ge=0, le=100)
    protected: float = Field(DEFAULT_WEIGHTS["protected"], ge=0, le=100)
    global_: float = Field(DEFAULT_WEIGHTS["global"], ge=0, le=100, alias="global")
    complexity: float = Field(DEFAULT_WEIGHTS["complexity"], ge=0, le=1)

    def as_dict(self) -> dict[str, float]:
        return {"roi": self.roi, "protected": self.protected, "global": self.global_, "complexity": self.complexity}


class MaskParamsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    params: dict[str, Any]
    width: int = Side
    height: int = Side


class EvaluateIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target: str = Field(..., max_length=4_000_000)
    roi: str | None = Field(None, max_length=4_000_000)
    protected: str | None = Field(None, max_length=4_000_000)
    view: View
    params: dict[str, Any]
    weights: Weights | None = None


class InverseIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target: str = Field(..., max_length=4_000_000)
    roi: str | None = Field(None, max_length=4_000_000)
    protected: str | None = Field(None, max_length=4_000_000)
    view: View = Field(default_factory=View)
    base: dict[str, Any] = Field(default_factory=lambda: {"max_iter": 200, "escape_radius": 4.0})
    families: list[str] = Field(default_factory=lambda: ["julia"], min_length=1, max_length=len(families.FAMILIES))
    method: Literal["multilevel", "differential_evolution", "random"] = "multilevel"
    budget: int = Field(1500, ge=10, le=20000)
    seed: int = Field(42, ge=0, le=2**31 - 1)
    resolution: int = Field(96, ge=32, le=256)
    weights: Weights = Field(default_factory=Weights)
    align: Literal["none", "similarity"] = "none"
    start: dict[str, Any] | None = None
    local_radius: float | None = Field(None, gt=0, le=2)
    top_k: int = Field(6, ge=1, le=20)
    baseline: bool = True


class ExperimentIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(..., min_length=1, max_length=120)
    target: str = Field(..., max_length=4_000_000)
    roi: str | None = Field(None, max_length=4_000_000)
    protected: str | None = Field(None, max_length=4_000_000)
    source: dict[str, Any] | None = None
    view: dict[str, Any] | None = None
    settings: dict[str, Any] | None = None
    result: dict[str, Any] | None = None


class DiscoverIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    target: str = Field(..., max_length=4_000_000)
    view: View = Field(default_factory=View)
    base: dict[str, Any] = Field(default_factory=lambda: {"max_iter": 200, "escape_radius": 4.0})
    families: list[str] | None = Field(None, max_length=len(families.FAMILIES))
    budget_per_family: int = Field(800, ge=20, le=5000)
    seed: int = Field(42, ge=0, le=2**31 - 1)
    resolution: int = Field(64, ge=32, le=192)
    complexity_weight: float = Field(0.01, ge=0, le=1)
    tolerance: float = Field(0.01, ge=0, le=1)
    align: Literal["none", "similarity"] = "none"


class BenchmarkIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quick: bool = False


def _base(base: dict[str, Any]) -> dict[str, Any]:
    allowed = {"max_iter", "escape_radius", "smooth"}
    bad = set(base) - allowed
    if bad:
        raise FFError("inv_base_params", names=", ".join(sorted(bad)))
    p = FractalParams.from_dict({"fractal": "julia", **base})
    p.validate()
    if p.max_iter > 5000:
        raise FFError("inv_max_iter")
    return {k: getattr(p, k) for k in base}


def _masks(target: str, roi: str | None, protected: str | None):
    t = decode_mask(target)
    assert t is not None
    if t.shape[0] != t.shape[1]:
        raise FFError("inv_target_not_square")
    size = (t.shape[1], t.shape[0])
    return t, decode_mask(roi, size), decode_mask(protected, size)


@router.get("/catalog")
def catalog() -> dict[str, Any]:
    return {
        "families": families.catalog(),
        "methods": list(METHODS),
        "discovery_families": FAST_FAMILIES,
        "defaults": {
            "families": families.DEFAULT_FAMILIES,
            "method": "multilevel",
            "budget": 1500,
            "seed": 42,
            "resolution": 96,
            "weights": dict(DEFAULT_WEIGHTS),
            "align": "none",
            "top_k": 6,
        },
        "limits": {"max_mask_side": MAX_MASK_SIDE, "max_budget": 20000},
    }


@router.post("/mask/from-params")
def from_params(req: MaskParamsIn) -> dict[str, Any]:
    m = mask_from_params(req.params, req.width, req.height)
    return {"mask": encode_mask(m), "width": req.width, "height": req.height, "coverage": float(m.mean())}


@router.post("/mask/from-image")
async def from_image(
    *,
    file: UploadFile = File(...),  # noqa: B008 - FastAPI dependency marker
    width: int = Form(256),
    height: int = Form(256),
    mode: str = Form("otsu"),
    threshold: float = Form(0.5),
    invert: bool = Form(False),
) -> dict[str, Any]:
    raw = await file.read(LIMITS.max_upload_bytes + 1)
    if len(raw) > LIMITS.max_upload_bytes:
        raise FFError("upload_too_large", status=413)
    m, thr = mask_from_image(raw, width, height, mode, threshold, invert)
    return {"mask": encode_mask(m), "width": width, "height": height, "coverage": float(m.mean()), "threshold": thr}


@router.post("/evaluate")
def evaluate(req: EvaluateIn) -> dict[str, Any]:
    t, roi, prot = _masks(req.target, req.roi, req.protected)
    params = {**req.params, **req.view.model_dump()}
    prob = Problem(t, req.view.model_dump(), {}, roi, prot, (req.weights or Weights()).as_dict())
    inside, soft, _ = prob.render_params(params, t.shape[0])
    cand = inside
    return {
        "metrics": all_metrics(t, cand, roi, prot),
        "mask": encode_mask(cand),
        "diff": encode_rgb(diff_image(t, cand, roi, prot)),
        "loss": prob.loss_raw(inside, soft, t.shape[0]),
    }


@router.post("/jobs")
def inverse_job(req: InverseIn) -> dict[str, Any]:
    t, roi, prot = _masks(req.target, req.roi, req.protected)
    base = _base(req.base)
    for fid in req.families:
        families.get(fid)
    start = None
    if req.start:
        start = {k: float(v) for k, v in req.start.items() if isinstance(v, (int, float)) and not isinstance(v, bool)}
        fp = req.start.get("formula_params") or {}
        if isinstance(fp.get("a"), list) and len(fp["a"]) == 2:
            start.update(a_re=float(fp["a"][0]), a_im=float(fp["a"][1]))

    def work(job: Job) -> dict[str, Any]:
        return run_inverse(
            t,
            req.view.model_dump(),
            base,
            req.families,
            req.method,
            req.budget,
            req.seed,
            req.resolution,
            req.weights.as_dict(),
            req.align,
            roi,
            prot,
            start,
            req.local_radius,
            req.top_k,
            req.baseline,
            job.token,
        )

    return JOBS.submit("inverse", work, 1800).public()


@router.post("/discover/jobs")
def discover_job(req: DiscoverIn) -> dict[str, Any]:
    t, _, _ = _masks(req.target, None, None)
    base = _base(req.base)
    fams = req.families or FAST_FAMILIES
    for fid in fams:
        families.get(fid)

    def work(job: Job) -> dict[str, Any]:
        return run_discovery(
            t,
            req.view.model_dump(),
            base,
            fams,
            req.budget_per_family,
            req.seed,
            req.resolution,
            req.complexity_weight,
            req.tolerance,
            req.align,
            job.token,
        )

    return JOBS.submit("formula-discovery", work, 3600).public()


@router.post("/benchmarks/jobs")
def benchmark_job(req: BenchmarkIn) -> dict[str, Any]:
    def work(job: Job) -> dict[str, Any]:
        return run_benchmark(req.quick, job.token)

    return JOBS.submit("inverse-benchmark", work, 3600).public()


@router.post("/experiments")
def save_experiment(req: ExperimentIn) -> dict[str, Any]:
    _masks(req.target, req.roi, req.protected)  # validate before storing
    return store.save(req.model_dump())


@router.get("/experiments")
def list_experiments() -> list[dict[str, Any]]:
    return store.list_all()


@router.get("/experiments/{eid}")
def get_experiment(eid: str) -> dict[str, Any]:
    return store.load(eid)


@router.delete("/experiments/{eid}")
def delete_experiment(eid: str) -> dict[str, Any]:
    store.delete(eid)
    return {"deleted": eid}


@router.get("/experiments/{eid}/csv")
def experiment_csv(eid: str) -> PlainTextResponse:
    doc = store.load(eid)
    return PlainTextResponse(
        store.candidates_csv(doc.get("result") or {}),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="inverse_{eid}.csv"'},
    )
