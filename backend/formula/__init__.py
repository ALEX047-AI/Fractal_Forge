"""Formula Engine: safe parsing and vectorised evaluation of user formulas.

``EXAMPLES`` is the public formula library (served by ``GET /api/catalog`` under
``formula.examples``). Every entry is a plain dict, reusable by other modules::

    id            stable identifier
    name          [ru, en]
    family        "classic" | "parametric" | "rational" | "newton" | "exotic"
    description   [ru, en] — what the formula shows and why its settings are chosen
    formula       text accepted by ``parse`` (with ``params`` as parameter names)
    mode          "mandelbrot" (z₀ = 0, c = pixel) | "julia" (z₀ = pixel, fixed c)
    params        {name: [re, im]} formula parameters
    c             [re, im] — Julia constant (optional)
    escape_radius optional, default 4
    view          {center_x, center_y, span} — a view that shows the structure
"""

from .evaluator import analyze, formula_field
from .parser import FUNCTIONS, FormulaError, parse, to_text


def _ex(  # noqa: PLR0917 - positional rows keep the example table readable
    id_: str,
    name: list[str],
    family: str,
    formula: str,
    mode: str,
    description: list[str],
    view: tuple[float, float, float],
    params: dict | None = None,
    c: list[float] | None = None,
    escape_radius: float | None = None,
) -> dict:
    """One entry of :data:`EXAMPLES` (fields documented in the module docstring)."""
    out: dict = {
        "id": id_,
        "name": name,
        "family": family,
        "formula": formula,
        "mode": mode,
        "params": params or {},
        "description": description,
        "view": {"center_x": view[0], "center_y": view[1], "span": view[2]},
    }
    if c is not None:
        out["c"] = c
    if escape_radius is not None:
        out["escape_radius"] = escape_radius
    return out


EXAMPLES = [
    # ---------------------------------------------------------------- classic families
    _ex(
        "quadratic",
        ["Квадратичная z² + c", "Quadratic z² + c"],
        "classic",
        "z^2 + c",
        "mandelbrot",
        [
            "Множество Мандельброта: точки c, для которых орбита нуля ограничена.",
            "The Mandelbrot set: parameters c whose orbit of 0 stays bounded.",
        ],
        (-0.6, 0, 3.4),
    ),
    _ex(
        "cubic",
        ["Кубическая z³ + c", "Cubic z³ + c"],
        "classic",
        "z^3 + c",
        "mandelbrot",
        [
            "Мультиброт степени 3: двукратная симметрия, два главных «кардиоида».",
            "Multibrot of degree 3: two-fold symmetry with two main bulbs.",
        ],
        (0, 0, 3.0),
    ),
    _ex(
        "quartic",
        ["Четвёртая степень z⁴ + c", "Quartic z⁴ + c"],
        "classic",
        "z^4 + c",
        "mandelbrot",
        ["Мультиброт степени 4: симметрия третьего порядка.", "Multibrot of degree 4: three-fold symmetry."],
        (-0.1, 0, 3.0),
    ),
    _ex(
        "julia",
        ["Жюлиа z² + c", "Julia z² + c"],
        "classic",
        "z^2 + c",
        "julia",
        [
            "Множество Жюлиа квадратичного отображения при фиксированном c (по умолчанию «дендрит-спираль»).",
            "Julia set of the quadratic map for a fixed c.",
        ],
        (0, 0, 3.4),
    ),
    _ex(
        "tricorn",
        ["Трикорн conj(z)² + c", "Tricorn conj(z)² + c"],
        "classic",
        "conj(z)^2 + c",
        "mandelbrot",
        [
            "Антиголоморфный аналог множества Мандельброта (Mandelbar): трёхлучевая симметрия.",
            "Anti-holomorphic analogue of the Mandelbrot set (Mandelbar) with three-fold symmetry.",
        ],
        (-0.3, 0, 4.0),
    ),
    _ex(
        "burning",
        ["«Горящий корабль»", "Burning Ship"],
        "classic",
        "(abs(re(z)) + abs(im(z))*i)^2 + c",
        "mandelbrot",
        [
            "Модули вещественной и мнимой частей перед возведением в квадрат ломают голоморфность. "
            "Ось Im здесь направлена вверх, поэтому «корабль» перевёрнут относительно классических картинок.",
            "Taking absolute values of the real and imaginary parts before squaring breaks holomorphy. "
            "Im points up here, so the ship is upside down compared with the classic images.",
        ],
        (-0.5, -0.5, 3.4),
    ),
    _ex(
        "celtic",
        ["«Кельтский» Мандельброт", "Celtic Mandelbrot"],
        "classic",
        "abs(re(z^2)) + im(z^2)*i + c",
        "mandelbrot",
        [
            "Модуль вещественной части z²: «кельтский узор» вдоль вещественной оси.",
            "Absolute value of Re z²: celtic knot-like patterns along the real axis.",
        ],
        (-0.5, 0, 4.0),
    ),
    # ---------------------------------------------------------------- with formula parameters
    _ex(
        "param",
        ["С параметром z² + a·conj(z) + c", "Parametric z² + a·conj(z) + c"],
        "parametric",
        "z^2 + a*conj(z) + c",
        "mandelbrot",
        [
            "Параметр a смешивает голоморфную и антиголоморфную части; меняйте a во вкладке «Параметры».",
            "Parameter a mixes holomorphic and anti-holomorphic terms; change a on the Settings tab.",
        ],
        (-0.5, 0, 3.6),
        params={"a": [0.25, 0.0]},
    ),
    _ex(
        "phoenix_like",
        ["Феникс-подобная z² + c + p·conj(z)", "Phoenix-like z² + c + p·conj(z)"],
        "parametric",
        "z^2 + c + p*conj(z)",
        "julia",
        [
            "Настоящий «Феникс» использует z₍ₙ₋₁₎; в языке формул нет памяти, поэтому член p·z₍ₙ₋₁₎ заменён "
            "на p·conj(z). Параметры c = 0.5667, p = −0.5 взяты из классического Феникса, но множество другое.",
            "The real Phoenix uses z₍ₙ₋₁₎; the formula language has no memory, so p·z₍ₙ₋₁₎ is replaced with "
            "p·conj(z). c = 0.5667 and p = −0.5 are the classic Phoenix values, but the set is different.",
        ],
        (0, 0, 3.4),
        params={"p": [-0.5, 0.0]},
        c=[0.5667, 0.0],
    ),
    _ex(
        "lambda",
        ["Логистическое λ·z(1 − z)", "Logistic λ·z(1 − z)"],
        "parametric",
        "c*z*(1 - z)",
        "julia",
        ["Комплексное логистическое отображение; c играет роль λ.", "Complex logistic map; c plays the role of λ."],
        (0.5, 0, 1.5),
        c=[2.9, 0.4],
    ),
    # ---------------------------------------------------------------- rational maps
    _ex(
        "perturbed",
        ["Возмущённая z² + c + p/z", "Perturbed z² + c + p/z"],
        "rational",
        "z^2 + c + p/z",
        "julia",
        [
            "Сингулярное возмущение квадратичного отображения (семейство Мак-Маллена). В режиме Мандельброта "
            "z₀ = 0 попадает в полюс, поэтому пример задан в режиме Жюлиа.",
            "Singular perturbation of the quadratic map (McMullen-type family). In Mandelbrot mode z₀ = 0 hits "
            "the pole, so the example uses Julia mode.",
        ],
        (0, 0, 3.4),
        params={"p": [0.05, 0.0]},
        c=[-0.7, 0.1],
        escape_radius=10,
    ),
    _ex(
        "mcmullen",
        ["Мак-Маллен z² + c + p/z²", "McMullen z² + c + p/z²"],
        "rational",
        "z^2 + c + p/z^2",
        "julia",
        [
            "При малом p множество Жюлиа распадается на «канторовы окружности».",
            "For small p the Julia set breaks into Cantor circles.",
        ],
        (0, 0, 3.4),
        params={"p": [-0.01, 0.0]},
        c=[-0.1, 0.0],
        escape_radius=10,
    ),
    _ex(
        "magnet",
        ["Магнитная модель I", "Magnet type I"],
        "rational",
        "((z^2 + c - 1)/(2*z + c - 2))^2",
        "mandelbrot",
        [
            "Отображение ренормгруппы модели Изинга на иерархической решётке. Нужен большой радиус выхода.",
            "Renormalisation map of the Ising model on a hierarchical lattice. Needs a large escape radius.",
        ],
        (1.3, 0, 6),
        escape_radius=100,
    ),
    _ex(
        "magnet2",
        ["Магнитная модель II", "Magnet type II"],
        "rational",
        "((z^3 + 3*(c - 1)*z + (c - 1)*(c - 2))/(3*z^2 + 3*(c - 2)*z + (c - 1)*(c - 2) + 1))^2",
        "mandelbrot",
        [
            "Вторая магнитная модель: рациональное отображение степени 6.",
            "Second magnet model: a rational map of degree 6.",
        ],
        (1.3, 0, 6),
        escape_radius=100,
    ),
    # ---------------------------------------------------------------- Newton-style
    _ex(
        "newton_relaxed",
        ["Ньютон с релаксацией a", "Relaxed Newton (factor a)"],
        "newton",
        "z - a*(z^3 - 1)/(3*z^2) + c",
        "julia",
        [
            "Метод Ньютона для z³ − 1 с перерелаксацией a = 2.2: часть орбит уходит на бесконечность, их и "
            "раскрашивает escape-time. Бассейны корней (a = 1) смотрите в семействе «Ньютон» студии; "
            "+c — сдвиг в духе фрактала Nova.",
            "Newton's method for z³ − 1 over-relaxed with a = 2.2: some orbits diverge and are coloured by escape "
            "time. For root basins (a = 1) use the Newton family in the Studio; +c is a Nova-style shift.",
        ],
        (0, 0, 3),
        params={"a": [2.2, 0.0]},
        c=[0.0, 0.0],
    ),
    # ---------------------------------------------------------------- exotic / transcendental
    _ex(
        "sine",
        ["Синус c·sin(z)", "Sine c·sin(z)"],
        "exotic",
        "c*sin(z)",
        "julia",
        [
            "Трансцендентное множество Жюлиа: бесконечно много «волос», нужен радиус 50+.",
            "Transcendental Julia set with infinitely many hairs; needs radius 50+.",
        ],
        (0, 0, 6.4),
        c=[1.0, 0.1],
        escape_radius=50,
    ),
    _ex(
        "sine_param",
        ["Плоскость параметров c·sin(z)", "Parameter plane of c·sin(z)"],
        "exotic",
        "c*cos(z) - pi/2",
        "mandelbrot",
        [
            "Замена z = w + π/2 переносит критическую точку sin в 0: w → c·cos(w) − π/2 сопряжено c·sin(z), "
            "поэтому режим Мандельброта (z₀ = 0) показывает плоскость параметров c.",
            "Substituting z = w + π/2 moves the critical point of sin to 0: w → c·cos(w) − π/2 is conjugate to "
            "c·sin(z), so Mandelbrot mode (z₀ = 0) shows its parameter plane.",
        ],
        (0, 0, 8),
        escape_radius=50,
    ),
    _ex(
        "sin_times_c",
        ["sin(z)·c, режим Жюлиа", "sin(z)·c, Julia mode"],
        "exotic",
        "sin(z)*c",
        "julia",
        [
            "То же семейство при c = 1 + 0.4i: множество Жюлиа без внутренних компонент. В режиме Мандельброта "
            "орбита нуля для sin(z)·c тривиальна (sin 0 = 0).",
            "The same family at c = 1 + 0.4i: a Julia set without interior. In Mandelbrot mode the orbit of 0 "
            "is trivial for sin(z)·c (sin 0 = 0).",
        ],
        (0, 0, 6.4),
        c=[1.0, 0.4],
        escape_radius=50,
    ),
    _ex(
        "exp",
        ["Экспонента exp(z) + c", "Exponential exp(z) + c"],
        "exotic",
        "exp(z) + c",
        "mandelbrot",
        [
            "Экспоненциальное семейство: «щупальца» вдоль вещественной оси, нужен радиус 50+.",
            "Exponential family: tentacles along the real axis; needs radius 50+.",
        ],
        (0, 0, 4),
        escape_radius=50,
    ),
    _ex(
        "cosh",
        ["cosh(z) + c", "cosh(z) + c"],
        "exotic",
        "cosh(z) + c",
        "mandelbrot",
        [
            "Гиперболический косинус: периодичность по мнимой оси с периодом 2π.",
            "Hyperbolic cosine: periodic along the imaginary axis with period 2π.",
        ],
        (0, 0, 7),
        escape_radius=50,
    ),
    _ex(
        "sin_plus_c",
        ["sin(z) + c", "sin(z) + c"],
        "exotic",
        "sin(z) + c",
        "mandelbrot",
        [
            "Аддитивное синус-семейство; критические точки sin в ±π/2, а не в 0, поэтому картинка — "
            "срез, а не настоящая плоскость параметров.",
            "Additive sine family; the critical points of sin are at ±π/2, not 0, so this is a slice rather "
            "than the true parameter plane.",
        ],
        (0, 0, 6),
        escape_radius=50,
    ),
]

__all__ = ["EXAMPLES", "FUNCTIONS", "FormulaError", "analyze", "formula_field", "parse", "to_text"]
