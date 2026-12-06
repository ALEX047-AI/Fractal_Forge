"""Single entry point of the Fractal Computation Engine.

``compute_field(params, width, height)`` returns a :class:`Field` — the raw
mathematical result (escape iterations, convergence data, densities or masks).
Colouring is a separate step (``backend.render``) so palette changes never
alter the mathematics.
"""
from __future__ import annotations

import hashlib
import json
import math
from dataclasses import asdict, dataclass, field
from typing import Any, Optional

import numpy as np

from ..config import LIMITS
from . import geometric, perturb, registry
from .cancel import NEVER, CancelToken
from . import jit
from .escape import escape_field
from .field import DENSITY, ESCAPE, LYAPUNOV, MASK, NEWTON, Field
from .lyapunov import lyapunov_field
from .newton import newton_field
from .viewport import Viewport



@dataclass
class FractalParams:
    fractal: str = "mandelbrot"
    center_x: float = -0.6
    center_y: float = 0.0
    span: float = 3.4
    rotation: float = 0.0
    max_iter: int = 250
    escape_radius: float = 4.0
    power: float = 3.0
    c_re: float = -0.7
    c_im: float = 0.27015
    phoenix_re: float = -0.5
    phoenix_im: float = 0.0
    newton_degree: int = 3
    relax_re: float = 1.0
    relax_im: float = 0.0
    depth: int = 8
    fill: bool = False
    points: int = 800_000
    seed: int = 1
    lyapunov_seq: str = "AABAB"
    formula: str = "z^2 + c"
    formula_mode: str = "mandelbrot"
    formula_params: dict[str, list[float]] = field(default_factory=dict)
    smooth: bool = True
    # exact decimal centre for deep zoom (perturbation); used when float64 cannot resolve the pixels
    center_x_hp: Optional[str] = None
    center_y_hp: Optional[str] = None

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "FractalParams":
        known = {k: v for k, v in data.items() if k in cls.__dataclass_fields__}
        return cls(**known)

    def viewport(self, width: int, height: int) -> Viewport:
        return Viewport(self.center_x, self.center_y, self.span, width, height, self.rotation)

    def validate(self) -> None:
        registry.get(self.fractal)
        for name in ("center_x", "center_y", "span", "rotation", "escape_radius", "power",
                     "c_re", "c_im", "phoenix_re", "phoenix_im", "relax_re", "relax_im"):
            if not math.isfinite(float(getattr(self, name))):
                raise ValueError(f"Параметр {name} должен быть конечным числом")
        if not (1 <= self.max_iter <= LIMITS.max_iter):
            raise ValueError(f"Число итераций должно быть от 1 до {LIMITS.max_iter}")
        if self.span <= 0:
            raise ValueError("Масштаб (span) должен быть положительным")
        if self.escape_radius < 2 and self.fractal not in ("newton", "lyapunov"):
            raise ValueError("Радиус выхода должен быть не меньше 2")
        if not (1.1 <= self.power <= 16):
            raise ValueError("Степень p должна быть в диапазоне 1.1–16")
        if not (0 < self.points <= LIMITS.max_fern_points):
            raise ValueError("Недопустимое число точек IFS")
        if (self.center_x_hp is None) != (self.center_y_hp is None):
            raise ValueError("Координаты высокой точности задаются парой center_x_hp, center_y_hp")
        if self.center_x_hp is not None:
            perturb.parse_hp(self.center_x_hp)
            perturb.parse_hp(str(self.center_y_hp))

    def deep(self, width: int) -> bool:
        """Use the perturbation path: hp centre given, family supported, float64 insufficient."""
        return (self.center_x_hp is not None and self.center_y_hp is not None
                and self.fractal in perturb.FAMILIES and not self.viewport(width, 2).precision_ok())

    def math_key(self, width: int, height: int) -> str:
        """Hash of everything that influences the mathematics (not colours)."""
        d = asdict(self)
        d.update(width=width, height=height)
        return hashlib.sha1(json.dumps(d, sort_keys=True, default=str).encode()).hexdigest()


def _bands(vp: Viewport) -> list[tuple[int, int]]:
    rows = max(1, min(vp.height, 65_536 // max(vp.width, 1)))
    return [(r, min(vp.height, r + rows)) for r in range(0, vp.height, rows)]


def _banded(vp: Viewport, fn, token: CancelToken):
    """Run ``fn(grid_rows)`` band by band (cancellation + progress between bands)."""
    results = []
    for r0, r1 in _bands(vp):
        token.check()
        results.append(fn(vp.complex_grid(r0, r1)))
        token.progress(r1 / vp.height)
    return tuple(np.concatenate([r[i] for r in results], axis=0) for i in range(len(results[0])))


def compute_field(p: FractalParams, width: int, height: int, token: CancelToken = NEVER,
                  use_fast: bool = True) -> Field:
    """Compute the raw field. ``use_fast=False`` forces the NumPy reference path."""
    p.validate()
    if token is NEVER:  # never mutate the shared sentinel
        token = CancelToken()
    vp = p.viewport(width, height)
    kind = registry.kind_of(p.fractal)
    fam = p.fractal
    meta: dict[str, Any] = {"fractal": fam, "precision_ok": vp.precision_ok(), "pixel_size": vp.pixel_size,
                            "engine": "numba" if (jit.AVAILABLE and use_fast and kind in ("escape", "newton", "lyapunov")
                                                  and fam != "formula") else "numpy"}

    if fam == "formula":
        from ..formula import formula_field

        params = {k: complex(v[0], v[1] if len(v) > 1 else 0.0) for k, v in p.formula_params.items()}
        info_box: dict[str, Any] = {}

        def fn(g):
            mu, ins, info = formula_field(p.formula, g, p.formula_mode, p.max_iter, p.escape_radius,
                                          complex(p.c_re, p.c_im), params, p.smooth, token,
                                          engine="auto" if use_fast else "numpy")
            info_box.update(info)
            return mu, ins

        mu, inside = _banded(vp, fn, token)
        meta["formula"] = info_box
        meta["engine"] = info_box.get("engine", "numpy")
        return Field(ESCAPE, mu.astype(np.float32), inside, p.max_iter, meta=meta)

    if kind == "escape" and p.deep(width):
        if p.span < perturb.MIN_SPAN:
            raise ValueError(f"Глубина масштабирования ограничена шириной области {perturb.MIN_SPAN:g}")
        cx_hp = perturb.parse_hp(str(p.center_x_hp))
        cy_hp = perturb.parse_hp(str(p.center_y_hp))
        cpar = complex(p.c_re, p.c_im)
        ref = perturb.compute_reference(fam, cx_hp, cy_hp, p.max_iter, p.escape_radius, cpar, p.span, width, token)
        totals: dict[str, int] = {"glitches_detected": 0, "rebased_pixels": 0, "rebases": 0}
        info_box = {}
        use_jit = jit.AVAILABLE and use_fast

        mus, insides = [], []
        for r0, r1 in _bands(vp):
            token.check()
            du, dv = vp.offsets(r0, r1)
            mu, ins, info = perturb.perturbation_field(fam, cx_hp, cy_hp, du, dv, p.max_iter, p.escape_radius,
                                                       p.smooth, cpar, p.span, width, token, use_jit, True, ref)
            for k in totals:
                totals[k] += info[k]
            info_box = info
            mus.append(mu)
            insides.append(ins)
            token.progress(r1 / vp.height)
        meta.update(engine="perturbation" + ("+numba" if use_jit else "+numpy"), precision_ok=True,
                    perturbation={**info_box, **totals})
        return Field(ESCAPE, np.concatenate(mus).astype(np.float32), np.concatenate(insides), p.max_iter, meta=meta)

    if kind == "escape":
        # only the multi-* families have a free degree; all others are quadratic by definition
        power = float(p.power) if fam in ("multibrot", "multijulia") else 2.0
        use_jit = jit.AVAILABLE and use_fast

        def fn(g):
            if use_jit:
                return jit.escape_jit(fam, g, p.max_iter, p.escape_radius, power, complex(p.c_re, p.c_im),
                                      complex(p.phoenix_re, p.phoenix_im), p.smooth)
            return escape_field(fam, g, p.max_iter, p.escape_radius, power, complex(p.c_re, p.c_im),
                                complex(p.phoenix_re, p.phoenix_im), p.smooth, token)

        mu, inside = _banded(vp, fn, token)
        return Field(ESCAPE, mu.astype(np.float32), inside, p.max_iter, meta=meta)

    if kind == "newton":
        if not (2 <= int(p.newton_degree) <= 12):
            raise ValueError("Степень многочлена Ньютона должна быть от 2 до 12")

        def fn(g):
            if jit.AVAILABLE and use_fast:
                return jit.newton_jit(g, int(p.newton_degree), p.max_iter, complex(p.relax_re, p.relax_im))
            return newton_field(g, int(p.newton_degree), p.max_iter, complex(p.relax_re, p.relax_im), token=token)

        it, root, nc = _banded(vp, fn, token)
        meta["roots"] = int(p.newton_degree)
        return Field(NEWTON, it.astype(np.float32), nc, p.max_iter, extra=root, meta=meta)

    if kind == "lyapunov":
        def fn(g):
            if jit.AVAILABLE and use_fast:
                lyapunov_field(g[:1, :1].real, g[:1, :1].imag, p.lyapunov_seq, 1)  # validates the sequence
                return (jit.lyapunov_jit(g.real, g.imag, p.lyapunov_seq, p.max_iter),)
            return (lyapunov_field(g.real, g.imag, p.lyapunov_seq, p.max_iter, token=token),)

        (lam,) = _banded(vp, fn, token)
        inside = ~(lam < 0)
        return Field(LYAPUNOV, lam.astype(np.float32), inside, p.max_iter, meta=meta)

    if kind == "mask":
        if fam == "sierpinski":
            m = geometric.sierpinski_mask(vp, p.depth)
        elif fam == "carpet":
            m = geometric.carpet_mask(vp, p.depth)
        elif fam == "cantor":
            m = geometric.cantor_dust_mask(vp, p.depth)
        elif fam == "koch":
            pts = geometric.koch_points(p.depth)
            m = geometric.fill_polygon(vp, pts) if p.fill else geometric.rasterize_polyline(vp, pts, token)
            if p.fill:
                m |= geometric.rasterize_polyline(vp, pts, token)
        elif fam == "dragon":
            m = geometric.rasterize_polyline(vp, geometric.dragon_points(p.depth), token)
        else:  # pragma: no cover - registry guarantees the family
            raise ValueError(fam)
        # colour coordinate from absolute position (consistent across tiles and zoom levels)
        _, y = vp.grid()
        home = registry.get(fam)["view"]
        grad = np.clip((y - (home["center_y"] - home["span"] / 2)) / home["span"], 0.0, 1.0)
        return Field(MASK, grad.astype(np.float32), m, 0, meta=meta)

    if kind == "density":
        hist = geometric.ifs_histogram(vp, points=int(p.points), seed=int(p.seed), token=token)
        val = np.log1p(hist.astype(np.float64))
        meta["points"] = int(p.points)
        return Field(DENSITY, val.astype(np.float32), hist > 0, 0, meta=meta)

    raise ValueError(f"Неподдерживаемый тип: {fam}")  # pragma: no cover


def legacy_dict(d: dict[str, Any]) -> dict[str, Any]:
    """Map MVP field names (``model``, ``c_real``…) to the current names."""
    out = dict(d)
    if "model" in out and "fractal" not in out:
        out["fractal"] = out.pop("model")
    if "c_real" in out:
        out["c_re"] = out.pop("c_real")
    if "c_imag" in out:
        out["c_im"] = out.pop("c_imag")
    return out
