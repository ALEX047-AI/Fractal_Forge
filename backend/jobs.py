"""Background job manager (bounded concurrency, progress, cancellation)."""

from __future__ import annotations

import threading
import time
import traceback
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .config import LIMITS
from .core.cancel import Cancelled, CancelToken
from .errors import FFError, render

STATES = ("queued", "running", "completed", "failed", "cancelled")
FINISHED = ("completed", "failed", "cancelled")
#: traceback frames kept in ``message`` for unexpected failures
_TRACEBACK_FRAMES = 3


@dataclass
class Job:
    """State of one background computation; ``public()`` is its JSON form."""

    id: str
    kind: str
    status: str = "queued"
    progress: float = 0.0
    message: str = ""
    result: Any = None
    error: str | None = None
    created: float = field(default_factory=time.time)
    started: float | None = None
    finished: float | None = None
    token: CancelToken = field(default_factory=CancelToken, repr=False)
    file_path: Path | str | None = None
    file_name: str | None = None
    file_media: str | None = None
    #: catalogue codes of ``error`` / ``message`` (re-rendered in the client's language)
    error_exc: FFError | None = field(default=None, repr=False)
    message_code: str | None = None

    def public(self, with_result: bool = True, lang: str = "ru") -> dict[str, Any]:
        """JSON view; ``error`` and ``message`` are rendered in ``lang`` when they come from the catalogue."""
        error = self.error
        if self.error_exc is not None:
            error = render(self.error_exc.code, lang, self.error_exc.params)
        d = {
            "id": self.id,
            "kind": self.kind,
            "status": self.status,
            "progress": round(self.progress, 4),
            "message": render(self.message_code, lang) if self.message_code else self.message,
            "error": error,
            "error_code": self.error_exc.code if self.error_exc is not None else None,
            "created": self.created,
            "started": self.started,
            "finished": self.finished,
            "has_file": self.file_path is not None,
            "file_name": self.file_name,
        }
        if with_result and self.status == "completed":
            d["result"] = self.result
        return d


class JobManager:
    """Thread pool running :class:`Job` functions; keeps the latest ``LIMITS.max_jobs_kept`` jobs."""

    def __init__(self, workers: int) -> None:
        self._pool = ThreadPoolExecutor(max_workers=workers, thread_name_prefix="ff-job")
        self._jobs: dict[str, Job] = {}
        self._lock = threading.Lock()

    def submit(self, kind: str, fn: Callable[[Job], Any], timeout_s: float | None = None) -> Job:
        """Queue ``fn(job)``; its return value becomes ``job.result``. ``timeout_s`` cancels it when exceeded."""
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
            job.message_code = "job_stopped_timeout" if str(exc) == "timeout" else "job_stopped_user"
            job.message = render(job.message_code, "ru")
        except FFError as exc:
            job.status = "failed"
            job.error = str(exc)
            job.error_exc = exc
        except ValueError as exc:
            job.status = "failed"
            job.error = str(exc)
        except Exception as exc:  # pragma: no cover - unexpected failures are reported, not hidden
            job.status = "failed"
            job.error = f"{type(exc).__name__}: {exc}"
            job.message = traceback.format_exc(limit=_TRACEBACK_FRAMES)
        finally:
            job.finished = time.time()

    def get(self, job_id: str) -> Job:
        """The job with ``job_id``; raises KeyError when it is unknown (or already trimmed)."""
        with self._lock:
            job = self._jobs.get(job_id)
        if job is None:
            raise KeyError(job_id)
        return job

    def cancel(self, job_id: str) -> Job:
        """Request cancellation; a queued job is cancelled at once, a running one at its next check."""
        job = self.get(job_id)
        if job.status in ("queued", "running"):
            job.token.cancel("cancelled")
            if job.status == "queued":
                job.status = "cancelled"
                job.finished = time.time()
        return job

    def list(self) -> list[Job]:
        """All kept jobs, newest first."""
        with self._lock:
            return sorted(self._jobs.values(), key=lambda j: -j.created)

    def _trim(self) -> None:
        if len(self._jobs) <= LIMITS.max_jobs_kept:
            return
        done = [j for j in sorted(self._jobs.values(), key=lambda j: j.created) if j.status in FINISHED]
        for j in done[: len(self._jobs) - LIMITS.max_jobs_kept]:
            self._jobs.pop(j.id, None)


JOBS = JobManager(LIMITS.max_jobs_running)
