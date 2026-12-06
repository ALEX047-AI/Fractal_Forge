"""Background job manager (bounded concurrency, progress, cancellation)."""
from __future__ import annotations

import threading
import time
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from typing import Any, Callable, Optional

from .config import LIMITS
from .core.cancel import Cancelled, CancelToken

STATES = ("queued", "running", "completed", "failed", "cancelled")


@dataclass
class Job:
    id: str
    kind: str
    status: str = "queued"
    progress: float = 0.0
    message: str = ""
    result: Any = None
    error: Optional[str] = None
    created: float = field(default_factory=time.time)
    started: Optional[float] = None
    finished: Optional[float] = None
    token: CancelToken = field(default_factory=CancelToken, repr=False)
    file_path: Optional[str] = None
    file_name: Optional[str] = None
    file_media: Optional[str] = None

    def public(self, with_result: bool = True) -> dict[str, Any]:
        d = {"id": self.id, "kind": self.kind, "status": self.status, "progress": round(self.progress, 4),
             "message": self.message, "error": self.error, "created": self.created, "started": self.started,
             "finished": self.finished, "has_file": self.file_path is not None, "file_name": self.file_name}
        if with_result and self.status == "completed":
            d["result"] = self.result
        return d


class JobManager:
    def __init__(self, workers: int) -> None:
        self._pool = ThreadPoolExecutor(max_workers=workers, thread_name_prefix="ff-job")
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()

    def submit(self, kind: str, fn: Callable[[Job], Any], timeout_s: float | None = None) -> Job:
        job = Job(id=uuid.uuid4().hex[:12], kind=kind)
        job.token = CancelToken(timeout_s=timeout_s, on_progress=lambda v: setattr(job, "progress", v))
        with self._lock:
            self._jobs[job.id] = job
            self._trim()
        self._pool.submit(self._run, job, fn)
        return job

    def _run(self, job: Job, fn: Callable[[Job], Any]) -> None:
        if job.token.cancelled:
            job.status = "cancelled"
            job.finished = time.time()
            return
        job.status = "running"
        job.started = time.time()
        try:
            job.result = fn(job)
            job.progress = 1.0
            job.status = "completed"
        except Cancelled as exc:
            job.status = "cancelled"
            job.message = "Остановлено по таймауту" if str(exc) == "timeout" else "Остановлено пользователем"
        except ValueError as exc:
            job.status = "failed"
            job.error = str(exc)
        except Exception as exc:  # pragma: no cover - unexpected failures are reported, not hidden
            job.status = "failed"
            job.error = f"{type(exc).__name__}: {exc}"
            job.message = traceback.format_exc(limit=3)
        finally:
            job.finished = time.time()

    def get(self, job_id: str) -> Job:
        with self._lock:
            job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(job_id)
        return job

    def cancel(self, job_id: str) -> Job:
        job = self.get(job_id)
        if job.status in ("queued", "running"):
            job.token.cancel("cancelled")
            if job.status == "queued":
                job.status = "cancelled"
                job.finished = time.time()
        return job

    def list(self) -> list[Job]:
        with self._lock:
            return sorted(self._jobs.values(), key=lambda j: -j.created)

    def _trim(self) -> None:
        if len(self._jobs) <= LIMITS.max_jobs_kept:
            return
        done = [j for j in sorted(self._jobs.values(), key=lambda j: j.created)
                if j.status in ("completed", "failed", "cancelled")]
        for j in done[: len(self._jobs) - LIMITS.max_jobs_kept]:
            self._jobs.pop(j.id, None)


JOBS = JobManager(LIMITS.max_jobs_running)
