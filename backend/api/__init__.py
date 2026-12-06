"""HTTP API package.

``routes.py`` holds the core endpoints; subsystems keep their endpoints in
``routes_<name>.py``. The list below is explicit on purpose: runtime discovery
with ``pkgutil`` finds nothing inside a PyInstaller archive, which silently
dropped these routes from the packaged build.
"""

from __future__ import annotations

from fastapi import APIRouter


def extra_routers() -> list[APIRouter]:
    from . import routes_gpu, routes_inverse, routes_research_batch  # noqa: PLC0415  # avoid import cycles at package import

    return [routes_gpu.router, routes_inverse.router, routes_research_batch.router]
