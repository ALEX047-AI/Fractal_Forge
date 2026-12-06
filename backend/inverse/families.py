"""Model families available to the inverse search ("formula library").

Each family is a parametric model: fixed parameters (e.g. the degree) plus a box
of free parameters searched by the optimiser.  ``complexity`` is the number of
free real parameters plus one for every discrete structural choice (degree,
template) — it is used as an Occam penalty when families are ranked.
"""

from __future__ import annotations

from typing import Any

from ..errors import FFError

FAMILIES: dict[str, dict[str, Any]] = {
    "julia": {
        "name": ["Жюлиа z² + c", "Julia z² + c"],
        "formula": "z ↦ z² + c",
        "fixed": {"fractal": "julia"},
        "params": [("c_re", -2.0, 0.6), ("c_im", -1.2, 1.2)],
        "complexity": 2,
    },
    "multijulia3": {
        "name": ["Жюлиа z³ + c", "Julia z³ + c"],
        "formula": "z ↦ z³ + c",
        "fixed": {"fractal": "multijulia", "power": 3.0},
        "params": [("c_re", -1.2, 1.2), ("c_im", -1.2, 1.2)],
        "complexity": 3,
    },
    "multijulia4": {
        "name": ["Жюлиа z⁴ + c", "Julia z⁴ + c"],
        "formula": "z ↦ z⁴ + c",
        "fixed": {"fractal": "multijulia", "power": 4.0},
        "params": [("c_re", -1.2, 1.2), ("c_im", -1.2, 1.2)],
        "complexity": 3,
    },
    "multijulia_p": {
        "name": ["Жюлиа zᵖ + c (дробная p)", "Julia zᵖ + c (real p)"],
        "formula": "z ↦ zᵖ + c",
        "fixed": {"fractal": "multijulia"},
        "params": [("c_re", -1.2, 1.2), ("c_im", -1.2, 1.2), ("power", 2.0, 6.0)],
        "complexity": 3,
    },
    "phoenix": {
        "name": ["Феникс", "Phoenix"],
        "formula": "zₙ₊₁ = zₙ² + c + p·zₙ₋₁",
        "fixed": {"fractal": "phoenix"},
        "params": [("c_re", -0.6, 0.8), ("c_im", -0.6, 0.6), ("phoenix_re", -0.8, 0.4), ("phoenix_im", -0.4, 0.4)],
        "complexity": 4,
    },
    "cubic_a": {
        "name": ["Шаблон z³ + a·z + c", "Template z³ + a·z + c"],
        "formula": "z ↦ z³ + a·z + c",
        "fixed": {"fractal": "formula", "formula": "z^3 + a*z + c", "formula_mode": "julia"},
        "params": [("c_re", -1.0, 1.0), ("c_im", -1.0, 1.0), ("a_re", -1.0, 1.0), ("a_im", -1.0, 1.0)],
        "complexity": 5,
    },
    "julia_pole": {
        "name": ["Шаблон z² + c + a/z²", "Template z² + c + a/z²"],
        "formula": "z ↦ z² + c + a/z²",
        "fixed": {"fractal": "formula", "formula": "z^2 + c + a/z^2", "formula_mode": "julia"},
        "params": [("c_re", -1.2, 0.6), ("c_im", -1.0, 1.0), ("a_re", -0.05, 0.05), ("a_im", -0.05, 0.05)],
        "complexity": 5,
    },
    "multibrot": {
        "name": ["Мультиброт zᵖ + c (степень)", "Multibrot zᵖ + c (degree)"],
        "formula": "z₀ = 0, z ↦ zᵖ + c",
        "fixed": {"fractal": "multibrot"},
        "params": [("power", 2.0, 8.0)],
        "complexity": 2,
    },
}

#: Families that are cheap enough for the default search
DEFAULT_FAMILIES = ["julia"]


def catalog() -> list[dict[str, Any]]:
    return [
        {
            "id": k,
            "name": v["name"],
            "formula": v["formula"],
            "complexity": v["complexity"],
            "params": [{"name": n, "lo": lo, "hi": hi} for n, lo, hi in v["params"]],
        }
        for k, v in FAMILIES.items()
    ]


def get(fid: str) -> dict[str, Any]:
    if fid not in FAMILIES:
        raise FFError("inv_unknown_family", family=fid)
    return FAMILIES[fid]


def build_params(fid: str, base: dict[str, Any], values: dict[str, float]) -> dict[str, Any]:
    """Full FractalParams dict for a family and a point of its parameter box."""
    fam = get(fid)
    p = {k: v for k, v in base.items() if k not in ("fractal", "formula", "formula_mode", "formula_params")}
    p.update(fam["fixed"])
    fparams: dict[str, list[float]] = {}
    for name, val in values.items():
        if name.startswith("a_"):
            pair = fparams.setdefault("a", [0.0, 0.0])
            pair[0 if name == "a_re" else 1] = float(val)
        else:
            p[name] = float(val)
    if fparams:
        p["formula_params"] = fparams
    return p


def _num(v: float, digits: int = 4) -> str:
    return f"{v:.{digits}f}".replace("-", "−")


def _cplx(re: float, im: float, digits: int = 4) -> str:
    sign = "−" if im < 0 else "+"
    return f"{_num(re, digits)} {sign} {abs(im):.{digits}f}i"


def formula_text(fid: str, values: dict[str, float]) -> str:
    fam = get(fid)
    parts = [fam["formula"]]
    if "c_re" in values:
        parts.append(f"c = {_cplx(values['c_re'], values['c_im'])}")
    if "phoenix_re" in values:
        parts.append(f"p = {_cplx(values['phoenix_re'], values['phoenix_im'])}")
    if "a_re" in values:
        parts.append(f"a = {_cplx(values['a_re'], values['a_im'])}")
    if "power" in values:
        parts.append(f"p = {_num(values['power'], 3)}")
    return ",  ".join(parts)
