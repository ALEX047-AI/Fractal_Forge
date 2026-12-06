"""FractalForge HTTP application.

Run:  python -m uvicorn backend.main:app --port 8000   (or ``python -m backend.server``)
If ``frontend/dist`` exists (production build), it is served at ``/``, so the
web and desktop builds use exactly the same interface.
"""

from __future__ import annotations

import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import __version__
from .api import extra_routers
from .api.routes import install_error_handlers, router
from .config import REPO_ROOT
from .core import jit
from .errors import FFError
from .security import guard

DIST = REPO_ROOT / "frontend" / "dist"


def _warm() -> None:
    try:
        jit.warmup()
        import scipy.stats  # noqa: F401, PLC0415  # the first import takes seconds on Windows; pay it off-request
    except Exception:  # pragma: no cover - a failed warm-up only costs speed
        pass


@asynccontextmanager
async def lifespan(_: FastAPI):
    threading.Thread(target=_warm, name="ff-warmup", daemon=True).start()
    yield


app = FastAPI(
    title="FractalForge",
    version=__version__,
    lifespan=lifespan,
    description="Fractal computation, research and visualisation API",
)
app.include_router(router)
for _extra in extra_routers():  # backend/api/routes_*.py — subsystem routers
    app.include_router(_extra)
install_error_handlers(app)
app.middleware("http")(guard)

if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise FFError("api_not_found", status=404)
        target = (DIST / path).resolve()
        if path and target.is_file() and DIST in target.parents:
            return FileResponse(target)
        return FileResponse(DIST / "index.html")
