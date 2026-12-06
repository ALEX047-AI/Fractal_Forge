"""FractalForge HTTP application.

Run:  python -m uvicorn backend.main:app --port 8000
If ``frontend/dist`` exists (production build), it is served at ``/``.
"""
from __future__ import annotations

import threading
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import __version__
from .api import extra_routers
from .api.routes import install_error_handlers, router
from .core import jit

DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"


def _warm() -> None:
    try:
        jit.warmup()
        import scipy.stats  # noqa: F401  (first import can be slow on Windows)
    except Exception:  # pragma: no cover - warm-up failures only cost speed
        pass


@asynccontextmanager
async def lifespan(_: FastAPI):
    threading.Thread(target=_warm, name="ff-warmup", daemon=True).start()
    yield


app = FastAPI(title="FractalForge", version=__version__, lifespan=lifespan,
              description="Fractal computation, research and visualisation API")
app.include_router(router)
for _extra in extra_routers():  # backend/api/routes_*.py — subsystem routers
    app.include_router(_extra)
install_error_handlers(app)

if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path == "api" or path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Неизвестный маршрут API")
        target = (DIST / path).resolve()
        if path and target.is_file() and DIST in target.parents:
            return FileResponse(target)
        return FileResponse(DIST / "index.html")
