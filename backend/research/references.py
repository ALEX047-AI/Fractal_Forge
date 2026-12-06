"""Reference structures with known dimension, used to validate box-counting.

These run inside the application (``GET /api/research/validation``) and in the
test-suite, so users can see how close the estimator gets on a finite raster.
"""

from __future__ import annotations

import math
from typing import Any

import numpy as np

from ..core import geometric
from ..core.viewport import Viewport
from ..errors import FFError
from .boxcount import box_count_dimension

LOG = math.log


def _square(n: int) -> np.ndarray:
    m = np.zeros((n, n), bool)
    m[n // 8 : 7 * n // 8, n // 8 : 7 * n // 8] = True
    return m


def _segment(n: int) -> np.ndarray:
    m = np.zeros((n, n), bool)
    m[n // 2, n // 16 : 15 * n // 16] = True
    return m


def _circle(n: int) -> np.ndarray:
    y, x = np.mgrid[0:n, 0:n]
    r = np.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5)
    return np.abs(r - 0.4 * n) < 0.75


REFERENCES: list[dict[str, Any]] = [
    {"id": "square", "name": ["Квадрат (заполненный)", "Filled square"], "theory": 2.0, "formula": "2"},
    {"id": "segment", "name": ["Отрезок", "Line segment"], "theory": 1.0, "formula": "1"},
    {"id": "circle", "name": ["Окружность", "Circle"], "theory": 1.0, "formula": "1"},
    {
        "id": "sierpinski",
        "name": ["Треугольник Серпинского", "Sierpinski triangle"],
        "theory": LOG(3) / LOG(2),
        "formula": "log 3 / log 2",
    },
    {
        "id": "carpet",
        "name": ["Ковёр Серпинского", "Sierpinski carpet"],
        "theory": LOG(8) / LOG(3),
        "formula": "log 8 / log 3",
    },
    {"id": "cantor", "name": ["Пыль Кантора", "Cantor dust"], "theory": LOG(4) / LOG(3), "formula": "log 4 / log 3"},
    {
        "id": "koch",
        "name": ["Кривая Коха (граница снежинки)", "Koch curve (snowflake boundary)"],
        "theory": LOG(4) / LOG(3),
        "formula": "log 4 / log 3",
    },
]


def reference_mask(rid: str, n: int = 1024) -> np.ndarray:
    if rid == "square":
        return _square(n)
    if rid == "segment":
        return _segment(n)
    if rid == "circle":
        return _circle(n)
    if rid == "sierpinski":
        return geometric.sierpinski_mask(Viewport(0.0, 0.2, 2.2, n, n), depth=int(math.log2(n)) + 2)
    if rid == "carpet":
        # one pixel per smallest square: n = 3^k · c works best; use span so that the carpet fills the frame
        return geometric.carpet_mask(Viewport(0.0, 0.0, 2.0, n, n), depth=max(1, int(math.log(n, 3))))
    if rid == "cantor":
        return geometric.cantor_dust_mask(Viewport(0.0, 0.0, 2.0, n, n), depth=max(1, int(math.log(n, 3))))
    if rid == "koch":
        return geometric.rasterize_polyline(Viewport(0.0, 0.0, 2.2, n, n), geometric.koch_points(7))
    raise FFError("res_unknown_reference", name=rid)


def run_validation(n: int = 1024, fit_min: int = 2, fit_max: int | None = None) -> list[dict[str, Any]]:
    if not (128 <= n <= 4096):
        raise FFError("res_validation_resolution")
    rows = []
    for ref in REFERENCES:
        m = reference_mask(ref["id"], n)
        res = box_count_dimension(m, fit_min=fit_min, fit_max=fit_max or n // 8)
        rows.append(
            {
                "id": ref["id"],
                "name": ref["name"],
                "theory": ref["theory"],
                "formula": ref["formula"],
                "estimate": res.dimension,
                "error": res.dimension - ref["theory"],
                "r_squared": res.r_squared,
                "ci_low": res.ci95[0],
                "ci_high": res.ci95[1],
                "resolution": n,
                "fit_range": [min(res.fit_sizes), max(res.fit_sizes)],
            }
        )
    return rows
