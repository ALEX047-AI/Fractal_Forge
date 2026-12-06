"""Catalogue of supported fractal families and their parameters.

The catalogue is served to the UI (``GET /api/catalog``) so that parameter
panels, ranges and defaults are defined in exactly one place.
"""

from __future__ import annotations

from typing import Any

from ..errors import FFError

P = dict[str, Any]


def _p(
    key: str,
    label: tuple[str, str],
    kind: str,
    default: Any,
    bounds: tuple[float, float, float] | None = None,
    **extra: Any,
) -> P:
    """Parameter spec for the UI: ``label`` is [ru, en], ``bounds`` is (min, max, step)."""
    d: P = {"key": key, "label": list(label), "type": kind, "default": default}
    if bounds is not None:
        d["min"], d["max"], d["step"] = bounds
    d.update(extra)
    return d


ITER = _p("max_iter", ("Итерации", "Iterations"), "int", 250, (1, 20000, 1))
RADIUS = _p("escape_radius", ("Радиус выхода", "Escape radius"), "float", 4.0, (2.0, 1e6, 0.5))
POWER = _p("power", ("Степень p", "Power p"), "float", 3.0, (1.1, 16.0, 0.1))
C_RE = _p("c_re", ("Re(c)", "Re(c)"), "float", -0.7, (-4.0, 4.0, 0.001))
C_IM = _p("c_im", ("Im(c)", "Im(c)"), "float", 0.27015, (-4.0, 4.0, 0.001))

FRACTALS: list[P] = [
    {
        "id": "mandelbrot",
        "kind": "escape",
        "name": ["Множество Мандельброта", "Mandelbrot set"],
        "formula": [
            "z₀ = 0,  zₙ₊₁ = zₙ² + c,  c — точка плоскости",
            "z₀ = 0,  zₙ₊₁ = zₙ² + c,  c — point of the plane",
        ],
        "view": {"center_x": -0.6, "center_y": 0.0, "span": 3.4},
        "params": [ITER, {**RADIUS, "default": 4.0}],
        "smooth": True,
        "dimension": {
            "boundary": 2.0,
            "note": [
                "Shishikura (1998): размерность Хаусдорфа границы равна 2",
                "Shishikura (1998): the Hausdorff dimension of the boundary is 2",
            ],
        },
    },
    {
        "id": "julia",
        "kind": "escape",
        "name": ["Множество Жюлиа", "Julia set"],
        "formula": [
            "z₀ — точка плоскости,  zₙ₊₁ = zₙ² + c,  c — параметр",
            "z₀ — point of the plane,  zₙ₊₁ = zₙ² + c,  c — parameter",
        ],
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 3.4},
        "params": [ITER, RADIUS, C_RE, C_IM],
        "smooth": True,
    },
    {
        "id": "burningship",
        "kind": "escape",
        "name": ["Горящий корабль", "Burning Ship"],
        "formula": "zₙ₊₁ = (|Re zₙ| + i|Im zₙ|)² + c",
        "view": {"center_x": -0.45, "center_y": -0.5, "span": 3.6},
        "params": [ITER, RADIUS],
        "smooth": True,
    },
    {
        "id": "multibrot",
        "kind": "escape",
        "name": ["Мультиброт", "Multibrot"],
        "formula": "zₙ₊₁ = zₙᵖ + c",
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 3.4},
        "params": [ITER, RADIUS, POWER],
        "smooth": True,
    },
    {
        "id": "multijulia",
        "kind": "escape",
        "name": ["Мульти-Жюлиа", "Multi-Julia"],
        "formula": ["z₀ — точка,  zₙ₊₁ = zₙᵖ + c", "z₀ — point,  zₙ₊₁ = zₙᵖ + c"],
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 3.2},
        "params": [ITER, RADIUS, POWER, {**C_RE, "default": 0.4}, {**C_IM, "default": 0.6}],
        "smooth": True,
    },
    {
        "id": "tricorn",
        "kind": "escape",
        "name": ["Трикорн (Мандельбар)", "Tricorn (Mandelbar)"],
        "formula": "zₙ₊₁ = conj(zₙ)² + c",
        "view": {"center_x": -0.3, "center_y": 0.0, "span": 3.6},
        "params": [ITER, RADIUS],
        "smooth": True,
    },
    {
        "id": "phoenix",
        "kind": "escape",
        "name": ["Феникс", "Phoenix"],
        "formula": "zₙ₊₁ = zₙ² + c + p·zₙ₋₁",
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 3.4, "rotation": 90.0},
        "params": [
            ITER,
            RADIUS,
            {**C_RE, "default": 0.5667},
            {**C_IM, "default": 0.0},
            _p("phoenix_re", ("Re(p)", "Re(p)"), "float", -0.5, (-2, 2, 0.001)),
            _p("phoenix_im", ("Im(p)", "Im(p)"), "float", 0.0, (-2, 2, 0.001)),
        ],
        "smooth": True,
    },
    {
        "id": "newton",
        "kind": "newton",
        "name": ["Фрактал Ньютона", "Newton fractal"],
        "formula": "zₙ₊₁ = zₙ − a·(zₙᵈ − 1)/(d·zₙᵈ⁻¹)",
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 3.0},
        "params": [
            {**ITER, "default": 60, "max": 2000},
            _p("newton_degree", ("Степень d", "Degree d"), "int", 3, (2, 12, 1)),
            _p("relax_re", ("Релаксация Re(a)", "Relaxation Re(a)"), "float", 1.0, (0.05, 2.0, 0.01)),
            _p("relax_im", ("Релаксация Im(a)", "Relaxation Im(a)"), "float", 0.0, (-1.0, 1.0, 0.01)),
        ],
        "smooth": True,
    },
    {
        "id": "lyapunov",
        "kind": "lyapunov",
        "name": ["Фрактал Ляпунова", "Lyapunov fractal"],
        "formula": "xₙ₊₁ = rₙxₙ(1−xₙ),  λ = ⟨log|rₙ(1−2xₙ)|⟩",
        "view": {"center_x": 3.4, "center_y": 3.4, "span": 1.2},
        "params": [
            {**ITER, "default": 200, "max": 4000},
            _p("lyapunov_seq", ("Последовательность", "Sequence"), "string", "AABAB", pattern="^[ABab]{1,32}$"),
        ],
        "smooth": False,
    },
    {
        "id": "sierpinski",
        "kind": "mask",
        "name": ["Треугольник Серпинского", "Sierpinski triangle"],
        "formula": ["Аттрактор трёх сжатий в 2 раза", "Attractor of three contractions by a factor of 2"],
        "view": {"center_x": 0.0, "center_y": 0.2, "span": 2.4},
        "params": [_p("depth", ("Глубина рекурсии", "Recursion depth"), "int", 8, (0, 24, 1))],
        "smooth": False,
        "dimension": {"set": 1.584962500721156, "formula": "log 3 / log 2"},
    },
    {
        "id": "carpet",
        "kind": "mask",
        "name": ["Ковёр Серпинского", "Sierpinski carpet"],
        "formula": ["Удаление центрального квадрата 3×3", "Removal of the central square of a 3×3 grid"],
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 2.3},
        "params": [_p("depth", ("Глубина рекурсии", "Recursion depth"), "int", 5, (0, 12, 1))],
        "smooth": False,
        "dimension": {"set": 1.892789260714372, "formula": "log 8 / log 3"},
    },
    {
        "id": "cantor",
        "kind": "mask",
        "name": ["Пыль Кантора", "Cantor dust"],
        "formula": ["C × C, C — канторово множество", "C × C, C — the Cantor set"],
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 2.3},
        "params": [_p("depth", ("Глубина рекурсии", "Recursion depth"), "int", 5, (0, 12, 1))],
        "smooth": False,
        "dimension": {"set": 1.261859507142915, "formula": "log 4 / log 3"},
    },
    {
        "id": "koch",
        "kind": "mask",
        "name": ["Снежинка Коха", "Koch snowflake"],
        "formula": ["Замена отрезка на 4 отрезка длины 1/3", "Replace a segment with 4 segments of length 1/3"],
        "view": {"center_x": 0.0, "center_y": 0.0, "span": 2.6},
        "params": [
            _p("depth", ("Глубина рекурсии", "Recursion depth"), "int", 5, (0, 8, 1)),
            _p("fill", ("Заливка", "Filled"), "bool", False),
        ],
        "smooth": False,
        "dimension": {
            "set": 1.261859507142915,
            "boundary": 1.261859507142915,
            "formula": "log 4 / log 3",
            "note": [
                "без заливки множество — сама кривая; с заливкой — область (D = 2), её граница — кривая Коха",
                "without fill the set is the curve itself; with fill it is a region (D = 2) bounded by the Koch curve",
            ],
        },
    },
    {
        "id": "dragon",
        "kind": "mask",
        "name": ["Кривая дракона", "Heighway dragon"],
        "formula": ["Последовательность поворотов складывания бумаги", "Turn sequence of repeatedly folded paper"],
        "view": {"center_x": 0.35, "center_y": -0.15, "span": 1.9},
        "params": [_p("depth", ("Глубина рекурсии", "Recursion depth"), "int", 14, (1, 20, 1))],
        "smooth": False,
        "dimension": {
            "set": 2.0,
            "boundary": 1.523627086,
            "note": ["кривая заполняет область; граница ≈ 1.5236", "the curve fills a region; its boundary ≈ 1.5236"],
        },
    },
    {
        "id": "fern",
        "kind": "density",
        "name": ["Папоротник Барнсли", "Barnsley fern"],
        "formula": [
            "Система итерированных функций из 4 аффинных отображений",
            "Iterated function system of 4 affine maps",
        ],
        "view": {"center_x": 0.25, "center_y": 5.0, "span": 7.5},
        "params": [
            _p("points", ("Число точек", "Points"), "int", 800000, (10000, 6000000, 10000)),
            _p("seed", ("Seed", "Seed"), "int", 1, (0, 2**31 - 1, 1)),
        ],
        "smooth": False,
    },
    {
        "id": "formula",
        "kind": "escape",
        "name": ["Пользовательская формула", "Custom formula"],
        "formula": "zₙ₊₁ = f(zₙ, c)",
        "view": {"center_x": -0.5, "center_y": 0.0, "span": 3.4},
        "params": [ITER, RADIUS],
        "smooth": True,
    },
]

THREE_D: list[P] = [
    {
        "id": "mandelbulb",
        "name": ["Мандельбульб", "Mandelbulb"],
        "params": [
            _p("power", ("Степень", "Power"), "float", 8.0, (2.0, 16.0, 0.1)),
            _p("iterations", ("Итерации", "Iterations"), "int", 10, (2, 30, 1)),
        ],
    },
    {
        "id": "menger",
        "name": ["Губка Менгера", "Menger sponge"],
        "params": [_p("iterations", ("Уровень", "Level"), "int", 4, (1, 7, 1))],
        "dimension": {"set": 2.726833027860842, "formula": "log 20 / log 3"},
    },
]

BY_ID = {f["id"]: f for f in FRACTALS}


def get(fid: str) -> P:
    """Catalogue entry of a 2D family; raises :class:`FFError` for an unknown id."""
    try:
        return BY_ID[fid]
    except KeyError as exc:
        raise FFError("fractal_unknown", fractal=fid) from exc


def kind_of(fid: str) -> str:
    """Computation kind of a family: escape, newton, lyapunov, mask or density."""
    return get(fid)["kind"]
