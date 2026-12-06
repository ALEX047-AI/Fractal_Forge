"""HTTP API package.

``routes.py`` holds the core endpoints; every ``routes_<name>.py`` module that
defines ``router`` (an ``APIRouter``) is discovered and mounted automatically,
so subsystems can add endpoints without editing ``main.py``.
"""
from __future__ import annotations

import importlib
import pkgutil
from typing import Any


def extra_routers() -> list[Any]:
    out = []
    for mod in sorted(pkgutil.iter_modules(__path__), key=lambda m: m.name):
        if mod.name.startswith("routes_"):
            module = importlib.import_module(f"{__name__}.{mod.name}")
            if hasattr(module, "router"):
                out.append(module.router)
    return out
