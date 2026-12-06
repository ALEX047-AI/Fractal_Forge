"""HTTP routes of the Application API.

Errors are raised as :class:`FFError` (machine ``code`` + parameters) and rendered
by the handlers of :func:`install_error_handlers` in the client's language
(``Accept-Language``); responses keep the ``detail`` field and add ``code``.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Annotated, Any

import numpy as np
from fastapi import APIRouter, File, Form, Request, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response

from .. import ENGINE_VERSION, __version__
from ..animation import timeline
from ..config import LIMITS, cache_dir
from ..core import jit, registry
from ..core.cancel import Cancelled, CancelToken
from ..core.compute import FractalParams, compute_field
from ..core.escape import JULIA_LIKE, make_step
from ..core.mandelbulb import Camera, render_3d
from ..discovery import DEFAULT_SPACES, DEFAULT_WEIGHTS, METRIC_KEYS, run_search
from ..errors import FFError, pick_lang, render
from ..errors import payload as error_payload
from ..formula import EXAMPLES, FUNCTIONS, FormulaError, analyze
from ..jobs import JOBS, Job
from ..render.colorize import COLOR_MODES, ColorParams
from ..render.palettes import BUILTIN, build_lut, resolve
from ..render.pipeline import CACHE, MEDIA, check_budget, encode, render_rgb, render_tiled
from ..research import (
    REFERENCES,
    box_counting,
    compare,
    measure_fractal,
    measure_image,
    resolution_study,
    run_validation,
    sensitivity,
    to_csv,
)
from ..storage import projects as store
from . import schemas

router = APIRouter(prefix="/api")
_RENDER_POOL = ThreadPoolExecutor(max_workers=3, thread_name_prefix="ff-render")
#: how often a waiting request polls for completion and client disconnects, s
_POLL_S = 0.05
#: non-standard "client closed request" status (nginx), used when the browser aborted a stale render
_STATUS_CLIENT_CLOSED = 499
#: time limits of background jobs, s
_RESEARCH_JOB_S = 900
_DISCOVERY_JOB_S = 1800
_EXPORT_JOB_S = 3600


def _lang(request: Request) -> str:
    return pick_lang(request.headers.get("accept-language"))


async def run_cancellable(request: Request, fn: Callable[[CancelToken], Any]) -> Any:
    """Run ``fn`` in a worker thread; cancel it when the client disconnects (stale request).

    Cancellation and timeouts become :class:`FFError` 499 / 408.
    """
    token = CancelToken(timeout_s=LIMITS.request_timeout_s)
    loop = asyncio.get_running_loop()
    fut = loop.run_in_executor(_RENDER_POOL, fn, token)
    while True:
        done, _ = await asyncio.wait({fut}, timeout=_POLL_S)
        if done:
            break
        if await request.is_disconnected():
            token.cancel("client disconnected")
    try:
        return fut.result()
    except Cancelled as exc:
        if str(exc) == "timeout":
            raise FFError("computation_timeout", status=408) from exc
        raise FFError("computation_cancelled", status=_STATUS_CLIENT_CLOSED) from exc


# ------------------------------------------------------------------ meta


@router.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "version": __version__,
        "engine": ENGINE_VERSION,
        "jit": jit.REASON,
        "jit_available": jit.AVAILABLE,
        "ffmpeg": timeline.ffmpeg_path() is not None,
        "cache": {"hits": CACHE.hits, "misses": CACHE.misses},
    }


@router.get("/catalog")
def catalog() -> dict[str, Any]:
    return {
        "version": __version__,
        "engine": ENGINE_VERSION,
        "fractals": registry.FRACTALS,
        "three_d": registry.THREE_D,
        "palettes": BUILTIN,
        "color_modes": list(COLOR_MODES),
        "formula": {
            "functions": sorted(FUNCTIONS),
            "constants": ["i", "pi", "e"],
            "variables": ["z", "c", "pixel"],
            "examples": EXAMPLES,
        },
        "discovery": {"spaces": DEFAULT_SPACES, "weights": DEFAULT_WEIGHTS, "metrics": list(METRIC_KEYS)},
        "research": {"targets": ["set", "boundary", "exterior"], "references": REFERENCES},
        "animation": {
            "easings": list(timeline.EASINGS),
            "formats": ["zip", "gif"] + (["mp4"] if timeline.ffmpeg_path() else []),
        },
        "limits": {
            "max_render_pixels": LIMITS.max_render_pixels,
            "max_export_pixels": LIMITS.max_export_pixels,
            "max_side": LIMITS.max_side,
            "max_iter": LIMITS.max_iter,
            "max_3d_pixels": LIMITS.max_3d_pixels,
            "max_animation_frames": LIMITS.max_animation_frames,
        },
    }


# ------------------------------------------------------------------ render


def _render(req: schemas.RenderIn, token: CancelToken) -> tuple[bytes, dict[str, Any]]:
    p = FractalParams.from_dict(req.fractal_params())
    cp = ColorParams.from_dict(req.color_params())
    check_budget(p, req.width, req.height, req.supersample)
    rgb, stats = render_rgb(p, cp, req.width, req.height, req.supersample, token=token)
    meta = {"params": req.fractal_params(), "color": req.color_params()}
    return encode(rgb, req.format, req.quality, meta), stats


@router.post("/render")
async def render_image(req: schemas.RenderIn, request: Request) -> Response:
    data, stats = await run_cancellable(request, lambda tok: _render(req, tok))
    return Response(
        data,
        media_type=MEDIA[req.format],
        headers={"X-FF-Stats": json.dumps(stats, ensure_ascii=True), "Cache-Control": "no-store"},
    )


@router.post("/orbit")
def orbit(req: schemas.OrbitIn) -> dict[str, Any]:
    """Orbit of a single point (for the coordinate inspector and Learning Center)."""
    fam = req.fractal
    if registry.kind_of(fam) != "escape" or fam == "formula":
        raise FFError("orbit_escape_only")
    power = req.power if fam in ("multibrot", "multijulia") else 2.0
    step, _, needs_prev = make_step(fam, power, complex(req.phoenix_re, req.phoenix_im))
    pix = complex(req.x, req.y)
    julia_like = fam in JULIA_LIKE
    z = np.array([pix if julia_like else 0j])
    c = complex(req.c_re, req.c_im) if julia_like else pix
    zp = np.zeros(1, complex) if needs_prev else None
    pts = [[float(z[0].real), float(z[0].imag)]]
    escaped_at = None
    with np.errstate(all="ignore"):
        for i in range(1, req.steps + 1):
            z, zn = step(z, c, zp)
            if needs_prev:
                zp = zn
            if not np.isfinite(z[0]):
                escaped_at = i
                break
            pts.append([float(z[0].real), float(z[0].imag)])
            if abs(z[0]) > req.escape_radius:
                escaped_at = i
                break
    return {
        "point": [req.x, req.y],
        "orbit": pts,
        "escaped_at": escaped_at,
        "bounded": escaped_at is None,
        "steps": req.steps,
        "escape_radius": req.escape_radius,
    }


@router.post("/formula/validate")
def formula_validate(req: schemas.FormulaIn, request: Request) -> dict[str, Any]:
    """Analysis of a formula, or ``{"ok": false, "error", "code", "position"}`` (HTTP 200) when invalid."""
    lang = _lang(request)
    params = {k: complex(*v) if len(v) == 2 else complex(v[0]) for k, v in req.params.items()}
    try:
        return analyze(req.formula, params, lang)
    except FormulaError as exc:
        return {"ok": False, "error": render(exc.code, lang, exc.params), "code": exc.code, "position": exc.position}


@router.post("/render3d")
async def render3d(req: schemas.Render3DIn, request: Request) -> Response:
    if req.width * req.height > LIMITS.max_3d_pixels:
        raise FFError("render3d_too_large", max=LIMITS.max_3d_pixels)

    def work(tok: CancelToken) -> bytes:
        lut = build_lut(resolve(req.palette, [s.model_dump() for s in req.stops] if req.stops else None))
        img, stats = render_3d(
            req.shape,
            req.width,
            req.height,
            power=req.power,
            iterations=req.iterations,
            cam=Camera(req.yaw, req.pitch, req.distance, req.fov),
            max_steps=req.max_steps,
            light_dir=(req.light_x, req.light_y, req.light_z),
            palette_lut=lut,
            ambient=req.ambient,
            token=tok,
        )
        return encode(img, "png", metadata={"render3d": req.model_dump(exclude={"stops"}), **stats})

    data = await run_cancellable(request, work)
    return Response(data, media_type="image/png", headers={"Cache-Control": "no-store"})


# ------------------------------------------------------------------ research


@router.post("/research/measure")
async def research_measure(req: schemas.MeasureIn, request: Request) -> dict[str, Any]:
    params = {k: v for k, v in req.model_dump().items() if k in schemas.FractalIn.model_fields}
    return await run_cancellable(
        request,
        lambda tok: measure_fractal(
            params, req.width, req.height, req.target, req.fit_min, req.fit_max, req.offsets, True, tok
        ),
    )


def _parse_roi(roi: str | None) -> tuple[int, int, int, int] | None:
    if not roi:
        return None
    try:
        x0, y0, x1, y1 = (int(float(x)) for x in roi.split(","))
    except ValueError as exc:  # also raised for a wrong number of values
        raise FFError("roi_invalid") from exc
    return x0, y0, x1, y1


@router.post("/research/image")
async def research_image(
    *,
    file: Annotated[UploadFile, File()],
    threshold: Annotated[float | None, Form()] = None,
    invert: Annotated[bool, Form()] = False,
    target: Annotated[str, Form()] = "set",
    roi: Annotated[str | None, Form()] = None,
    fit_min: Annotated[int | None, Form()] = None,
    fit_max: Annotated[int | None, Form()] = None,
) -> dict[str, Any]:
    raw = await file.read(LIMITS.max_upload_bytes + 1)
    if len(raw) > LIMITS.max_upload_bytes:
        raise FFError("upload_too_large", status=413)
    if target not in ("set", "boundary"):
        raise FFError("image_target_invalid")
    return measure_image(raw, threshold, invert, _parse_roi(roi), target, fit_min, fit_max)


@router.get("/research/validation")
def research_validation(request: Request, n: int = 1024) -> dict[str, Any]:
    return {"rows": run_validation(n), "resolution": n, "note": render("research_validation_note", _lang(request))}


@router.post("/research/csv")
def research_csv(req: schemas.CsvIn) -> PlainTextResponse:
    text = to_csv(req.rows, req.columns, req.meta)
    return PlainTextResponse(
        text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{req.filename}"'},
    )


@router.post("/research/jobs")
def research_job(req: schemas.ResearchJobIn) -> dict[str, Any]:
    if req.kind == "resolution":
        job = JOBS.submit(
            "research.resolution",
            lambda j: resolution_study(req.params, req.resolutions, req.target, req.offsets, j.token),
            _RESEARCH_JOB_S,
        )
    elif req.kind == "sensitivity":
        if not req.parameter:
            raise FFError("sensitivity_parameter_required")
        job = JOBS.submit(
            "research.sensitivity",
            lambda j: sensitivity(req.params, req.parameter or "", req.values, req.size, req.target, j.token),
            _RESEARCH_JOB_S,
        )
    else:
        job = JOBS.submit(
            "research.compare", lambda j: compare(req.items, req.size, req.target, j.token), _RESEARCH_JOB_S
        )
    return job.public()


@router.post("/research/box-counting")
def legacy_box_counting(req: schemas.RenderIn) -> dict[str, Any]:
    """MVP endpoint kept for compatibility: box-counting of the bounded set."""
    p = FractalParams.from_dict(req.fractal_params())
    check_budget(p, req.width, req.height, 1)
    return box_counting(compute_field(p, req.width, req.height).inside)


# ------------------------------------------------------------------ discovery & animation & export jobs


@router.post("/discovery/jobs")
def discovery_job(req: schemas.DiscoveryIn) -> dict[str, Any]:
    job = JOBS.submit(
        "discovery",
        lambda j: run_search(
            req.base, req.space, req.strategy, req.budget, req.seed, req.weights, req.size, req.keep, req.color, j.token
        ),
        _DISCOVERY_JOB_S,
    )
    return job.public()


def _job_dir(job: Job) -> Path:
    """Directory for the job's result files; disposable, hence under the cache directory."""
    d = cache_dir() / "jobs" / job.id
    d.mkdir(parents=True, exist_ok=True)
    return d


@router.post("/animation/frame")
async def animation_frame(req: schemas.FrameIn, request: Request) -> Response:
    kfs = [k.model_dump() for k in req.keyframes]
    data = await run_cancellable(request, lambda tok: timeline.preview_png(kfs, req.time, req.width, req.height, tok))
    return Response(data, media_type="image/png", headers={"Cache-Control": "no-store"})


@router.post("/animation/state")
def animation_state(req: schemas.FrameIn) -> dict[str, Any]:
    params, color = timeline.state_at([k.model_dump() for k in req.keyframes], req.time)
    return {"time": req.time, "params": params, "color": color}


@router.post("/animation/jobs")
def animation_job(req: schemas.AnimationJobIn) -> dict[str, Any]:
    kfs = [k.model_dump() for k in req.keyframes]
    timeline.validate_keyframes(kfs)
    frames = len(timeline.frame_times(req.duration, req.fps))
    if req.format == "mp4" and not timeline.ffmpeg_path():
        raise FFError("ffmpeg_missing")

    def work(job: Job) -> dict[str, Any]:
        path, name, media = timeline.export_sequence(
            kfs,
            req.duration,
            req.fps,
            req.width,
            req.height,
            fmt=req.format,
            out_dir=_job_dir(job),
            supersample=req.supersample,
            token=job.token,
        )
        job.file_path, job.file_name, job.file_media = path, name, media
        return {"file": name, "bytes": path.stat().st_size, "frames": frames}

    return JOBS.submit("animation", work, _EXPORT_JOB_S).public()


@router.post("/export/image")
def export_image(req: schemas.ExportIn) -> dict[str, Any]:
    p = FractalParams.from_dict(req.fractal_params())
    cp = ColorParams.from_dict(req.color_params())
    p.validate()
    cp.validate()
    check_budget(p, req.width, req.height, req.supersample, export=True)
    ext = "jpg" if req.format in ("jpeg", "jpg") else req.format

    def work(job: Job) -> dict[str, Any]:
        rgb = render_tiled(p, cp, req.width, req.height, req.supersample, token=job.token)
        data = encode(rgb, req.format, req.quality, {"params": req.fractal_params(), "color": req.color_params()})
        path = _job_dir(job) / f"export.{ext}"
        path.write_bytes(data)
        job.file_path = path
        job.file_name = f"fractalforge_{p.fractal}_{req.width}x{req.height}.{ext}"
        job.file_media = MEDIA[req.format]
        return {"file": job.file_name, "bytes": len(data), "width": req.width, "height": req.height}

    return JOBS.submit("export", work, _EXPORT_JOB_S).public()


def _job(job_id: str) -> Job:
    try:
        return JOBS.get(job_id)
    except KeyError as exc:
        raise FFError("job_not_found", status=404) from exc


@router.get("/jobs")
def jobs_list(request: Request) -> list[dict[str, Any]]:
    lang = _lang(request)
    return [j.public(with_result=False, lang=lang) for j in JOBS.list()]


@router.get("/jobs/{job_id}")
def job_get(job_id: str, request: Request) -> dict[str, Any]:
    return _job(job_id).public(lang=_lang(request))


@router.post("/jobs/{job_id}/cancel")
def job_cancel(job_id: str, request: Request) -> dict[str, Any]:
    _job(job_id)
    return JOBS.cancel(job_id).public(lang=_lang(request))


@router.get("/jobs/{job_id}/file")
def job_file(job_id: str) -> FileResponse:
    job = _job(job_id)
    if job.status != "completed" or not job.file_path or not Path(job.file_path).exists():
        raise FFError("job_file_not_ready", status=409)
    return FileResponse(job.file_path, media_type=job.file_media or "application/octet-stream", filename=job.file_name)


# ------------------------------------------------------------------ projects & library


async def _json_body(request: Request, default: str = "") -> Any:
    try:
        return json.loads((await request.body()).decode("utf-8") or default)
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise FFError("json_object_expected") from exc


@router.get("/projects")
def projects_list(request: Request) -> list[dict[str, Any]]:
    lang = _lang(request)
    items = store.list_projects()
    for item in items:
        if item.get("error_code"):
            item["error"] = render(item["error_code"], lang)
    return items


@router.post("/projects")
async def projects_save(request: Request) -> dict[str, Any]:
    return store.save(store.parse_bytes(await request.body()))


@router.post("/projects/import")
async def projects_import(file: Annotated[UploadFile, File()]) -> dict[str, Any]:
    proj = store.parse_bytes(await file.read(store.MAX_PROJECT_BYTES + 1))
    proj["id"] = store.new_id()  # imported copies never overwrite an existing project
    return store.save(proj)


@router.post("/projects/validate")
async def projects_validate(request: Request) -> dict[str, Any]:
    return store.parse_bytes(await request.body())


@router.get("/projects/{pid}")
def projects_get(pid: str) -> dict[str, Any]:
    return store.load(pid)


@router.get("/projects/{pid}/export")
def projects_export(pid: str) -> Response:
    proj = store.load(pid)
    safe = "".join(ch if ch.isalnum() or ch in "-_" else "_" for ch in proj["name"])[:60] or "project"
    return Response(
        json.dumps(proj, ensure_ascii=False, indent=2),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{safe}.fractalforge.json"'},
    )


@router.delete("/projects/{pid}")
def projects_delete(pid: str) -> dict[str, Any]:
    store.delete(pid)
    return {"deleted": pid}


@router.get("/autosave")
def autosave_get() -> dict[str, Any] | None:
    return store.load_autosave()


@router.put("/autosave")
async def autosave_put(request: Request) -> dict[str, Any]:
    return store.save_autosave(store.migrate(await _json_body(request, "{}")))


@router.get("/library/{collection}")
def library_list(collection: str) -> list[dict[str, Any]]:
    store.check_collection(collection)
    return store.library_list(collection)


@router.post("/library/{collection}")
async def library_put(collection: str, request: Request) -> dict[str, Any]:
    return store.library_put(collection, await _json_body(request))


@router.delete("/library/{collection}/{item_id}")
def library_delete(collection: str, item_id: str) -> dict[str, Any]:
    store.library_delete(collection, item_id)
    return {"deleted": item_id}


# ------------------------------------------------------------------ error rendering


def _localized(exc: FFError, lang: str) -> FFError:
    """Copy of ``exc`` whose nested FFError parameters (e.g. the cause of a project error) are rendered in ``lang``."""
    params = {
        k: render(v.code, lang, _localized(v, lang).params) if isinstance(v, FFError) else v
        for k, v in exc.params.items()
    }
    return FFError(exc.code, status=exc.status, **params)


def error_response(exc: FFError, lang: str) -> dict[str, Any]:
    """``{"code", "detail", "params"}`` (+ ``position`` for formula errors) in ``lang``."""
    body = error_payload(_localized(exc, lang), lang)
    if isinstance(exc, FormulaError):
        body["position"] = exc.position
    return body


def install_error_handlers(app: Any) -> None:
    """Map exceptions of the engine to JSON error responses (``detail`` is always present)."""

    @app.exception_handler(FFError)
    async def _ff_error(request: Request, exc: FFError) -> JSONResponse:
        return JSONResponse(error_response(exc, _lang(request)), status_code=exc.status)

    @app.exception_handler(RequestValidationError)
    async def _request_invalid(request: Request, exc: RequestValidationError) -> JSONResponse:
        # an FFError raised inside a schema validator keeps its own code; other schema violations
        # keep FastAPI's list of field errors as ``detail``
        for err in exc.errors():
            cause = (err.get("ctx") or {}).get("error")
            if isinstance(cause, FFError):
                return JSONResponse(error_response(cause, _lang(request)), status_code=422)
        return JSONResponse({"code": "request_invalid", "detail": jsonable_encoder(exc.errors())}, status_code=422)

    @app.exception_handler(ValueError)
    async def _value_error(_: Request, exc: ValueError) -> JSONResponse:
        # a ValueError without a catalogue code (third-party validation): its own text is the detail
        return JSONResponse({"code": "invalid_value", "detail": str(exc)}, status_code=422)

    @app.exception_handler(FileNotFoundError)
    async def _not_found(request: Request, _: FileNotFoundError) -> JSONResponse:
        return JSONResponse(error_response(FFError("not_found", status=404), _lang(request)), status_code=404)
