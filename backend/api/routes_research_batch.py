"""Research Lab: batch image analysis, saved studies and their comparison.

Endpoints (all under ``/api/research``):

* ``POST /batch`` — multipart ``files`` (several images) + shared parameters → background job;
* ``GET  /batch/{job_id}/export.csv|.json`` — export of a finished batch job;
* ``GET|POST /studies``, ``GET|DELETE /studies/{id}`` — saved studies (research store);
* ``POST /studies/{id}/recompute`` — reproducibility check from stored sources and masks;
* ``GET  /studies/{id}/export.json?images=1``, ``/studies/{id}/export.csv``;
* ``GET  /studies/{id}/files/{index}/{source|mask}`` — stored image (looked up by index);
* ``POST /studies/compare`` — side-by-side comparison of 2–8 studies.
"""
from __future__ import annotations

import json
from typing import Any, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse, PlainTextResponse, Response
from pydantic import BaseModel, Field

from ..config import LIMITS
from ..jobs import JOBS, Job
from ..research import store
from ..research.batch import MAX_BATCH_FILES, BatchParams, ImageRejected, precheck_image, run_batch, safe_label

router = APIRouter(prefix="/api")

MAX_BATCH_BYTES_FACTOR = 4  # total upload of one batch ≤ 4 × max_upload_bytes


def _err(exc: Exception) -> HTTPException:
    if isinstance(exc, FileNotFoundError):
        return HTTPException(404, "Исследование или файл не найдены")
    return HTTPException(422, str(exc))


@router.post("/research/batch")
async def research_batch(files: list[UploadFile] = File(...), threshold_mode: str = Form("otsu"),
                         threshold: Optional[float] = Form(None), invert: bool = Form(False),
                         target: str = Form("set"), fit_min: Optional[int] = Form(None),
                         fit_max: Optional[int] = Form(None), offsets: int = Form(1)) -> dict[str, Any]:
    try:
        params = BatchParams(threshold_mode, threshold if threshold_mode == "fixed" else None, invert, target,
                             fit_min or None, fit_max or None, offsets).validate()
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not files:
        raise HTTPException(422, "Не переданы изображения")
    if len(files) > MAX_BATCH_FILES:
        raise HTTPException(422, f"Не более {MAX_BATCH_FILES} изображений в пакете")
    items: list[tuple[str, bytes]] = []
    total = 0
    for k, f in enumerate(files):
        raw = await f.read(LIMITS.max_upload_bytes + 1)
        label = safe_label(f.filename, k)
        if len(raw) > LIMITS.max_upload_bytes:
            raise HTTPException(413, f"Файл №{k + 1} ({label}) превышает {LIMITS.max_upload_bytes // (1024 * 1024)} МБ")
        total += len(raw)
        if total > LIMITS.max_upload_bytes * MAX_BATCH_BYTES_FACTOR:
            raise HTTPException(413, "Суммарный размер пакета слишком велик")
        try:
            precheck_image(raw, LIMITS.max_upload_bytes, LIMITS.max_upload_pixels)
        except ImageRejected as exc:
            raise HTTPException(415, f"Файл №{k + 1} ({label}): {exc}") from exc
        items.append((label, raw))

    def work(job: Job) -> dict[str, Any]:
        staging = store.Staging()
        res = run_batch(items, params, LIMITS.max_upload_bytes, LIMITS.max_upload_pixels, job.token, staging.on_mask)
        return staging.finish(res)

    return JOBS.submit("research.batch", work, 1800).public()


def _batch_result(job_id: str) -> dict[str, Any]:
    try:
        job = JOBS.get(job_id)
    except KeyError as exc:
        raise HTTPException(404, "Задача не найдена") from exc
    if job.kind != "research.batch":
        raise HTTPException(404, "Задача не является пакетным анализом")
    if job.status != "completed":
        raise HTTPException(409, "Пакетный анализ ещё не завершён")
    return job.result


def _attachment(name: str) -> dict[str, str]:
    return {"Content-Disposition": f'attachment; filename="{name}"', "Cache-Control": "no-store"}


@router.get("/research/batch/{job_id}/export.csv")
def batch_export_csv(job_id: str) -> PlainTextResponse:
    res = _batch_result(job_id)
    return PlainTextResponse(store.rows_csv(res["rows"], store.batch_meta(res)), media_type="text/csv; charset=utf-8",
                             headers=_attachment(f"batch_{res.get('batch_id', job_id)}.csv"))


@router.get("/research/batch/{job_id}/export.json")
def batch_export_json(job_id: str) -> Response:
    res = _batch_result(job_id)
    data = {"schema": "fractalforge.research-batch.v1", **res,
            "rows": [{k: v for k, v in r.items() if k != "mask_png"} for r in res["rows"]]}
    return Response(json.dumps(data, ensure_ascii=False, indent=1), media_type="application/json",
                    headers=_attachment(f"batch_{res.get('batch_id', job_id)}.json"))


# ------------------------------------------------------------------ saved studies

class StudySaveIn(BaseModel):
    batch_id: str = Field(..., max_length=32)
    name: str = Field("", max_length=200)
    notes: str = Field("", max_length=20000)


class StudyCompareIn(BaseModel):
    ids: list[str] = Field(..., min_length=2, max_length=8)


@router.get("/research/studies")
def studies_list() -> list[dict[str, Any]]:
    return store.list_studies()


@router.post("/research/studies")
def studies_save(req: StudySaveIn) -> dict[str, Any]:
    try:
        return store.save_study(req.batch_id, req.name, req.notes)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc


@router.post("/research/studies/compare")
def studies_compare(req: StudyCompareIn) -> dict[str, Any]:
    try:
        return store.compare_studies(req.ids)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc


@router.get("/research/studies/{sid}")
def studies_get(sid: str) -> dict[str, Any]:
    try:
        return store.load_study(sid)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc


@router.delete("/research/studies/{sid}")
def studies_delete(sid: str) -> dict[str, Any]:
    try:
        store.delete_study(sid)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc
    return {"deleted": sid}


@router.post("/research/studies/{sid}/recompute")
def studies_recompute(sid: str) -> dict[str, Any]:
    try:
        return store.recompute(sid, LIMITS.max_upload_bytes, LIMITS.max_upload_pixels)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc


@router.get("/research/studies/{sid}/export.json")
def studies_export_json(sid: str, images: bool = False) -> Response:
    try:
        data = store.export_study_json(sid, images)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc
    return Response(json.dumps(data, ensure_ascii=False, indent=1), media_type="application/json",
                    headers=_attachment(f"study_{sid}{'_images' if images else ''}.json"))


@router.get("/research/studies/{sid}/export.csv")
def studies_export_csv(sid: str) -> PlainTextResponse:
    try:
        text = store.export_study_csv(sid)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc
    return PlainTextResponse(text, media_type="text/csv; charset=utf-8", headers=_attachment(f"study_{sid}.csv"))


@router.get("/research/studies/{sid}/files/{index}/{kind}")
def studies_file(sid: str, index: int, kind: str) -> FileResponse:
    try:
        path, media = store.study_file(sid, index, kind)
    except (ValueError, FileNotFoundError) as exc:
        raise _err(exc) from exc
    return FileResponse(path, media_type=media, headers={"Cache-Control": "no-store"})


