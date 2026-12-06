"""HTTP routes of the Application API."""
from __future__ import annotations

import asyncio
import json
import os
import tempfile
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Callable, Optional

import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response

from .. import ENGINE_VERSION, __version__
from ..animation import timeline
from ..config import LIMITS, data_dir
from ..core import jit, registry
from ..core.cancel import Cancelled, CancelToken
from ..core.compute import FractalParams
from ..core.escape import make_step
from ..core.mandelbulb import Camera, render_3d
from ..discovery import DEFAULT_SPACES, DEFAULT_WEIGHTS, METRIC_KEYS, run_search
from ..errors import FFError, pick_lang
from ..errors import payload as error_payload
from ..formula import EXAMPLES, FUNCTIONS, FormulaError, analyze
from ..jobs import JOBS, Job
from ..render.colorize import COLOR_MODES, ColorParams
from ..render.palettes import BUILTIN, build_lut, resolve
from ..render.pipeline import MEDIA, CACHE, check_budget, encode, render_rgb, render_tiled
from ..research import (REFERENCES, box_counting, compare, measure_fractal, measure_image, resolution_study,
                        run_validation, sensitivity, to_csv)
from ..storage import projects as store
from . import schemas as S

router = APIRouter(prefix="/api")
_RENDER_POOL = ThreadPoolExecutor(max_workers=3, thread_name_prefix="ff-render")


async def run_cancellable(request: Request, fn: Callable[[CancelToken], Any]) -> Any:
    """Run ``fn`` in a worker thread; cancel it when the client disconnects (stale request)."""
    token = CancelToken(timeout_s=LIMITS.request_timeout_s)
    loop = asyncio.get_running_loop()
    fut = loop.run_in_executor(_RENDER_POOL, fn, token)
    while True:
        done, _ = await asyncio.wait({fut}, timeout=0.05)
        if done:
            break
        if await request.is_disconnected():
            token.cancel("client disconnected")
    try:
        return fut.result()
    except Cancelled as exc:
        raise HTTPException(status_code=408 if str(exc) == "timeout" else 499,
                            detail="Вычисление прервано: " + ("превышено время" if str(exc) == "timeout" else "запрос отменён")) from exc


# ------------------------------------------------------------------ meta

@router.get("/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "version": __version__, "engine": ENGINE_VERSION, "jit": jit.REASON,
            "jit_available": jit.AVAILABLE, "ffmpeg": timeline.ffmpeg_path() is not None,
            "cache": {"hits": CACHE.hits, "misses": CACHE.misses}}


@router.get("/catalog")
def catalog() -> dict[str, Any]:
    return {
        "version": __version__, "engine": ENGINE_VERSION, "fractals": registry.FRACTALS, "three_d": registry.THREE_D,
        "palettes": BUILTIN, "color_modes": list(COLOR_MODES),
        "formula": {"functions": sorted(FUNCTIONS), "constants": ["i", "pi", "e"], "variables": ["z", "c", "pixel"],
                    "examples": EXAMPLES},
        "discovery": {"spaces": DEFAULT_SPACES, "weights": DEFAULT_WEIGHTS, "metrics": list(METRIC_KEYS)},
        "research": {"targets": ["set", "boundary", "exterior"], "references": REFERENCES},
        "animation": {"easings": list(timeline.EASINGS), "formats": ["zip", "gif"] + (["mp4"] if timeline.ffmpeg_path() else [])},
        "limits": {"max_render_pixels": LIMITS.max_render_pixels, "max_export_pixels": LIMITS.max_export_pixels,
                   "max_side": LIMITS.max_side, "max_iter": LIMITS.max_iter, "max_3d_pixels": LIMITS.max_3d_pixels,
                   "max_animation_frames": LIMITS.max_animation_frames},
    }


# ------------------------------------------------------------------ render

def _render(req: S.RenderIn, token: CancelToken) -> tuple[bytes, dict[str, Any]]:
    p = FractalParams.from_dict(req.fractal_params())
    cp = ColorParams.from_dict(req.color_params())
    check_budget(p, req.width, req.height, req.supersample)
    rgb, stats = render_rgb(p, cp, req.width, req.height, req.supersample, token)
    meta = {"params": req.fractal_params(), "color": req.color_params()}
    return encode(rgb, req.format, req.quality, meta), stats


@router.post("/render")
async def render(req: S.RenderIn, request: Request) -> Response:
    data, stats = await run_cancellable(request, lambda tok: _render(req, tok))
    return Response(data, media_type=MEDIA[req.format],
                    headers={"X-FF-Stats": json.dumps(stats, ensure_ascii=True), "Cache-Control": "no-store"})


@router.post("/orbit")
def orbit(req: S.OrbitIn) -> dict[str, Any]:
    """Orbit of a single point (for the coordinate inspector and Learning Center)."""
    fam = req.fractal
    if registry.kind_of(fam) != "escape" or fam == "formula":
        raise HTTPException(422, "Орбиты доступны для escape-time семейств")
    power = req.power if fam in ("multibrot", "multijulia") else 2.0
    step, _, needs_prev = make_step(fam, power, complex(req.phoenix_re, req.phoenix_im))
    pix = complex(req.x, req.y)
    julia_like = fam in ("julia", "multijulia", "phoenix")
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
            if abs(z[0]) > req.escape_radius and escaped_at is None:
                escaped_at = i
                break
    return {"point": [req.x, req.y], "orbit": pts, "escaped_at": escaped_at, "bounded": escaped_at is None,
            "steps": req.steps, "escape_radius": req.escape_radius}


@router.post("/formula/validate")
def formula_validate(req: S.FormulaIn) -> dict[str, Any]:
    try:
        return analyze(req.formula, {k: complex(*v) if len(v) == 2 else complex(v[0]) for k, v in req.params.items()})
    except FormulaError as exc:
        return {"ok": False, "error": exc.message, "position": exc.position}


@router.post("/render3d")
async def render3d(req: S.Render3DIn, request: Request) -> Response:
    if req.width * req.height > LIMITS.max_3d_pixels:
        raise HTTPException(422, f"3D-рендер на CPU ограничен {LIMITS.max_3d_pixels} пикселями")

    def work(tok: CancelToken) -> bytes:
        lut = build_lut(resolve(req.palette, [s.model_dump() for s in req.stops] if req.stops else None))
        img, stats = render_3d(req.shape, req.width, req.height, req.power, req.iterations,
                               Camera(req.yaw, req.pitch, req.distance, req.fov), req.max_steps,
                               light_dir=(req.light_x, req.light_y, req.light_z), palette_lut=lut,
                               ambient=req.ambient, token=tok)
        return encode(img, "png", metadata={"render3d": req.model_dump(exclude={"stops"}), **stats})

    data = await run_cancellable(request, work)
    return Response(data, media_type="image/png", headers={"Cache-Control": "no-store"})


# ------------------------------------------------------------------ research

@router.post("/research/measure")
async def research_measure(req: S.MeasureIn, request: Request) -> dict[str, Any]:
    params = {k: v for k, v in req.model_dump().items() if k in S.FractalIn.model_fields}
    return await run_cancellable(request, lambda tok: measure_fractal(
        params, req.width, req.height, req.target, req.fit_min, req.fit_max, req.offsets, True, tok))


@router.post("/research/image")
async def research_image(file: UploadFile = File(...), threshold: Optional[float] = Form(None),
                         invert: bool = Form(False), target: str = Form("set"), roi: Optional[str] = Form(None),
                         fit_min: Optional[int] = Form(None), fit_max: Optional[int] = Form(None)) -> dict[str, Any]:
    raw = await file.read(LIMITS.max_upload_bytes + 1)
    if len(raw) > LIMITS.max_upload_bytes:
        raise HTTPException(413, "Файл превышает допустимый размер")
    if target not in ("set", "boundary"):
        raise HTTPException(422, "Цель измерения изображения: set или boundary")
    roi_t = None
    if roi:
        try:
            parts = [int(float(x)) for x in roi.split(",")]
            if len(parts) != 4:
                raise ValueError
            roi_t = tuple(parts)
        except ValueError as exc:
            raise HTTPException(422, "ROI задаётся как x0,y0,x1,y1") from exc
    return measure_image(raw, threshold, invert, roi_t, target, fit_min, fit_max)  # type: ignore[arg-type]


@router.get("/research/validation")
def research_validation(n: int = 1024) -> dict[str, Any]:
    return {"rows": run_validation(n), "resolution": n,
            "note": "Оценки на конечном растре; отклонение от теории уменьшается с ростом разрешения"}


@router.post("/research/csv")
def research_csv(req: S.CsvIn) -> PlainTextResponse:
    text = to_csv(req.rows, req.columns, req.meta)
    return PlainTextResponse(text, media_type="text/csv; charset=utf-8",
                             headers={"Content-Disposition": f'attachment; filename="{req.filename}"'})


@router.post("/research/jobs")
def research_job(req: S.ResearchJobIn) -> dict[str, Any]:
    if req.kind == "resolution":
        job = JOBS.submit("research.resolution", lambda j: resolution_study(req.params, req.resolutions, req.target,
                                                                              req.offsets, j.token), 900)
    elif req.kind == "sensitivity":
        if not req.parameter:
            raise HTTPException(422, "Укажите исследуемый параметр")
        job = JOBS.submit("research.sensitivity", lambda j: sensitivity(req.params, req.parameter or "", req.values,
                                                                          req.size, req.target, j.token), 900)
    else:
        job = JOBS.submit("research.compare", lambda j: compare(req.items, req.size, req.target, j.token), 900)
    return job.public()


@router.post("/research/box-counting")
def legacy_box_counting(req: S.RenderIn) -> dict[str, Any]:
    """MVP endpoint kept for compatibility: box-counting of the bounded set."""
    from ..core.compute import compute_field

    p = FractalParams.from_dict(req.fractal_params())
    check_budget(p, req.width, req.height, 1)
    f = compute_field(p, req.width, req.height)
    return box_counting(f.inside)


# ------------------------------------------------------------------ discovery & animation & export jobs

@router.post("/discovery/jobs")
def discovery_job(req: S.DiscoveryIn) -> dict[str, Any]:
    job = JOBS.submit("discovery", lambda j: run_search(req.base, req.space, req.strategy, req.budget, req.seed,
                                                          req.weights, req.size, req.keep, req.color, j.token), 1800)
    return job.public()


def _job_dir(job: Job) -> str:
    d = data_dir() / "jobs" / job.id
    d.mkdir(parents=True, exist_ok=True)
    return str(d)


@router.post("/animation/frame")
async def animation_frame(req: S.FrameIn, request: Request) -> Response:
    kfs = [k.model_dump() for k in req.keyframes]
    data = await run_cancellable(request, lambda tok: timeline.preview_png(kfs, req.time, req.width, req.height, tok))
    return Response(data, media_type="image/png", headers={"Cache-Control": "no-store"})


@router.post("/animation/state")
def animation_state(req: S.FrameIn) -> dict[str, Any]:
    params, color = timeline.state_at([k.model_dump() for k in req.keyframes], req.time)
    return {"time": req.time, "params": params, "color": color}


@router.post("/animation/jobs")
def animation_job(req: S.AnimationJobIn) -> dict[str, Any]:
    kfs = [k.model_dump() for k in req.keyframes]
    timeline.validate_keyframes(kfs)
    timeline.frame_times(req.duration, req.fps)
    if req.format == "mp4" and not timeline.ffmpeg_path():
        raise HTTPException(422, "FFmpeg не найден: экспорт MP4 недоступен")

    def work(job: Job) -> dict[str, Any]:
        path, name, media = timeline.export_sequence(kfs, req.duration, req.fps, req.width, req.height, req.format,
                                                     _job_dir(job), req.supersample, job.token)
        job.file_path, job.file_name, job.file_media = path, name, media
        return {"file": name, "bytes": os.path.getsize(path), "frames": len(timeline.frame_times(req.duration, req.fps))}

    return JOBS.submit("animation", work, 3600).public()


@router.post("/export/image")
def export_image(req: S.ExportIn) -> dict[str, Any]:
    p = FractalParams.from_dict(req.fractal_params())
    cp = ColorParams.from_dict(req.color_params())
    p.validate()
    check_budget(p, req.width, req.height, req.supersample, export=True)
    ext = "jpg" if req.format in ("jpeg", "jpg") else req.format

    def work(job: Job) -> dict[str, Any]:
        rgb = render_tiled(p, cp, req.width, req.height, req.supersample, job.token)
        data = encode(rgb, req.format, req.quality, {"params": req.fractal_params(), "color": req.color_params()})
        path = os.path.join(_job_dir(job), f"export.{ext}")
        with open(path, "wb") as f:
            f.write(data)
        job.file_path, job.file_name, job.file_media = path, f"fractalforge_{p.fractal}_{req.width}x{req.height}.{ext}", MEDIA[req.format]
        return {"file": job.file_name, "bytes": len(data), "width": req.width, "height": req.height}

    return JOBS.submit("export", work, 3600).public()


@router.get("/jobs")
def jobs_list() -> list[dict[str, Any]]:
    return [j.public(with_result=False) for j in JOBS.list()]


@router.get("/jobs/{job_id}")
def job_get(job_id: str) -> dict[str, Any]:
    try:
        return JOBS.get(job_id).public()
    except KeyError as exc:
        raise HTTPException(404, "Задача не найдена") from exc


@router.post("/jobs/{job_id}/cancel")
def job_cancel(job_id: str) -> dict[str, Any]:
    try:
        return JOBS.cancel(job_id).public()
    except KeyError as exc:
        raise HTTPException(404, "Задача не найдена") from exc


@router.get("/jobs/{job_id}/file")
def job_file(job_id: str) -> FileResponse:
    try:
        job = JOBS.get(job_id)
    except KeyError as exc:
        raise HTTPException(404, "Задача не найдена") from exc
    if job.status != "completed" or not job.file_path or not os.path.exists(job.file_path):
        raise HTTPException(409, "Файл результата ещё не готов")
    return FileResponse(job.file_path, media_type=job.file_media or "application/octet-stream",
                        filename=job.file_name)


# ------------------------------------------------------------------ projects & library

@router.get("/projects")
def projects_list() -> list[dict[str, Any]]:
    return store.list_projects()


@router.post("/projects")
async def projects_save(request: Request) -> dict[str, Any]:
    raw = await request.body()
    return store.save(store.parse_bytes(raw))


@router.post("/projects/import")
async def projects_import(file: UploadFile = File(...)) -> dict[str, Any]:
    raw = await file.read(store.MAX_PROJECT_BYTES + 1)
    proj = store.parse_bytes(raw)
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
    return Response(json.dumps(proj, ensure_ascii=False, indent=2), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="{safe}.fractalforge.json"'})


@router.delete("/projects/{pid}")
def projects_delete(pid: str) -> dict[str, Any]:
    store.delete(pid)
    return {"deleted": pid}


@router.get("/autosave")
def autosave_get() -> Optional[dict[str, Any]]:
    return store.load_autosave()


@router.put("/autosave")
async def autosave_put(request: Request) -> dict[str, Any]:
    return store.save_autosave(store.migrate(json.loads((await request.body()).decode("utf-8") or "{}")))


@router.get("/library/{collection}")
def library_list(collection: str) -> list[dict[str, Any]]:
    store._lib_path(collection)
    return store.library_list(collection)


@router.post("/library/{collection}")
async def library_put(collection: str, request: Request) -> dict[str, Any]:
    try:
        item = json.loads((await request.body()).decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise HTTPException(422, "Ожидается JSON-объект") from exc
    return store.library_put(collection, item)


@router.delete("/library/{collection}/{item_id}")
def library_delete(collection: str, item_id: str) -> dict[str, Any]:
    store.library_delete(collection, item_id)
    return {"deleted": item_id}


def install_error_handlers(app: Any) -> None:
    @app.exception_handler(FFError)
    async def _ff_error(request: Request, exc: FFError) -> JSONResponse:
        return JSONResponse(error_payload(exc, pick_lang(request.headers.get("accept-language"))),
                            status_code=exc.status)

    @app.exception_handler(store.ProjectError)
    async def _project_error(_: Request, exc: store.ProjectError) -> JSONResponse:
        return JSONResponse({"detail": str(exc)}, status_code=422)

    @app.exception_handler(FormulaError)
    async def _formula_error(_: Request, exc: FormulaError) -> JSONResponse:
        return JSONResponse({"detail": exc.message, "position": exc.position}, status_code=422)

    @app.exception_handler(ValueError)
    async def _value_error(_: Request, exc: ValueError) -> JSONResponse:
        return JSONResponse({"detail": str(exc)}, status_code=422)

    @app.exception_handler(FileNotFoundError)
    async def _not_found(_: Request, exc: FileNotFoundError) -> JSONResponse:
        return JSONResponse({"detail": "Объект не найден"}, status_code=404)
