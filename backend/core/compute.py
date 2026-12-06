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
from collections.abc import Callable
from dataclasses import asdict, dataclass, field
from typing import Any

import numpy as np

from ..config import LIMITS
from ..errors import FFError
from ..formula import formula_field
from . import geometric, jit, perturb, registry
from .cancel import NEVER, CancelToken
from .escape import escape_field
from .field import DENSITY, ESCAPE, LYAPUNOV, MASK, NEWTON, Field
from .lyapunov import lyapunov_field, validate_sequence
from .newton import DEGREE_RANGE, newton_field
from .viewport import Viewport

#: pixels per band; the cancel token is checked and progress reported between bands
BAND_PIXELS = 65_536
#: admissible degree of the Multibrot/Multi-Julia map (the registry exposes the same range)
POWER_RANGE = (1.1, 16.0)
#: families with a free degree; every other escape-time family is quadratic by definition
FREE_DEGREE = ("multibrot", "multijulia")
_FINITE_FIELDS = (
    "center_x",
    "center_y",
    "span",
    "rotation",
    "escape_radius",
    "power",
    "c_re",
    "c_im",
    "phoenix_re",
    "phoenix_im",
    "relax_re",
    "relax_im",
)


@dataclass
class FractalParams:
    """Every parameter that influences the mathematics of a 2D fractal (not its colouring)."""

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
    center_x_hp: str | None = None
    center_y_hp: str | None = None

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> FractalParams:
        """Build from a dict, ignoring keys that are not parameters (colours, output size…)."""
        known = {k: v for k, v in data.items() if k in cls.__dataclass_fields__}
        return cls(**known)

    def viewport(self, width: int, height: int) -> Viewport:
        return Viewport(self.center_x, self.center_y, self.span, width, height, self.rotation)

    def validate(self) -> None:
        """Raise :class:`FFError` for parameters no family can compute (NaN/inf, ranges, hp pair)."""
        registry.get(self.fractal)
        for name in _FINITE_FIELDS:
            if not math.isfinite(float(getattr(self, name))):
                raise FFError("param_not_finite", name=name)
        if not (1 <= self.max_iter <= LIMITS.max_iter):
            raise FFError("max_iter_range", max=LIMITS.max_iter)
        if self.span <= 0:
            raise FFError("span_not_positive")
        # Newton and Lyapunov do not use an escape radius
        if self.escape_radius < 2 and self.fractal not in ("newton", "lyapunov"):
            raise FFError("escape_radius_too_small")
        if not (POWER_RANGE[0] <= self.power <= POWER_RANGE[1]):
            raise FFError("power_range", lo=POWER_RANGE[0], hi=POWER_RANGE[1])
        if not (DEGREE_RANGE[0] <= int(self.newton_degree) <= DEGREE_RANGE[1]):
            raise FFError("newton_degree_range", lo=DEGREE_RANGE[0], hi=DEGREE_RANGE[1])
        if not (0 < self.points <= LIMITS.max_fern_points):
            raise FFError("ifs_points_range", min=1, max=LIMITS.max_fern_points)
        if (self.center_x_hp is None) != (self.center_y_hp is None):
            raise FFError("hp_pair_required")
        if self.center_x_hp is not None:
            perturb.parse_hp(self.center_x_hp)
            perturb.parse_hp(str(self.center_y_hp))

    def deep(self, width: int) -> bool:
        """Use the perturbation path: hp centre given, family supported, float64 insufficient."""
        return (
            self.center_x_hp is not None
            and self.center_y_hp is not None
            and self.fractal in perturb.FAMILIES
            and not self.viewport(width, 2).precision_ok()
        )

    def math_key(self, width: int, height: int) -> str:
        """Hash of everything that influences the mathematics (not colours)."""
        d = asdict(self)
        d.update(width=width, height=height)
        return hashlib.sha1(json.dumps(d, sort_keys=True, default=str).encode()).hexdigest()


def _bands(vp: Viewport) -> list[tuple[int, int]]:
    rows = max(1, min(vp.height, BAND_PIXELS // max(vp.width, 1)))
    return [(r, min(vp.height, r + rows)) for r in range(0, vp.height, rows)]


def _banded(vp: Viewport, fn: Callable[[np.ndarray], tuple[np.ndarray, ...]], token: CancelToken) -> tuple:
    """Run ``fn(grid_rows)`` band by band (cancellation + progress between bands)."""
    results = []
    for r0, r1 in _bands(vp):
        token.check()
        results.append(fn(vp.complex_grid(r0, r1)))
        token.progress(r1 / vp.height)
    return tuple(np.concatenate([r[i] for r in results], axis=0) for i in range(len(results[0])))


def compute_field(
    p: FractalParams, width: int, height: int, token: CancelToken = NEVER, use_fast: bool = True
) -> Field:
    """Compute the raw field of ``p`` on a ``width`` × ``height`` raster.

    ``use_fast=False`` forces the NumPy reference path (the Numba kernels are
    otherwise used when available).  Raises :class:`FFError` for invalid
    parameters and :class:`Cancelled` when ``token`` is cancelled or times out.
    """
    p.validate()
    if token is NEVER:  # never mutate the shared sentinel
        token = CancelToken()
    vp = p.viewport(width, height)
    kind = registry.kind_of(p.fractal)
    use_jit = jit.AVAILABLE and use_fast
    meta: dict[str, Any] = {
        "fractal": p.fractal,
        "precision_ok": vp.precision_ok(),
        "pixel_size": vp.pixel_size,
        "engine": "numba" if (use_jit and kind in ("escape", "newton", "lyapunov")) else "numpy",
    }
    if p.fractal == "formula":
        return _formula(p, vp, token, use_fast, meta)
    if kind == "escape" and p.deep(width):
        return _deep_escape(p, vp, token, use_jit, meta)
    if kind == "escape":
        return _escape(p, vp, token, use_jit, meta)
    if kind == "newton":
        return _newton(p, vp, token, use_jit, meta)
    if kind == "lyapunov":
        return _lyapunov(p, vp, token, use_jit, meta)
    if kind == "mask":
        return _mask(p, vp, token, meta)
    return _density(p, vp, token, meta)


def _formula(p: FractalParams, vp: Viewport, token: CancelToken, use_fast: bool, meta: dict[str, Any]) -> Field:
    params = {k: complex(v[0], v[1] if len(v) > 1 else 0.0) for k, v in p.formula_params.items()}
    info_box: dict[str, Any] = {}

    def fn(g: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        mu, ins, info = formula_field(
            p.formula,
            g,
            p.formula_mode,
            p.max_iter,
            p.escape_radius,
            c_param=complex(p.c_re, p.c_im),
            params=params,
            smooth=p.smooth,
            token=token,
            engine="auto" if use_fast else "numpy",
        )
        info_box.update(info)
        return mu, ins

    mu, inside = _banded(vp, fn, token)
    meta["formula"] = info_box
    meta["engine"] = info_box.get("engine", "numpy")
    return Field(ESCAPE, mu.astype(np.float32), inside, p.max_iter, meta=meta)


def _deep_escape(p: FractalParams, vp: Viewport, token: CancelToken, use_jit: bool, meta: dict[str, Any]) -> Field:
    """Perturbation path: one exact reference orbit, float64 deltas per band."""
    if p.span < perturb.MIN_SPAN:
        raise FFError("deep_zoom_limit", min_span=perturb.MIN_SPAN)
    cx_hp = perturb.parse_hp(str(p.center_x_hp))
    cy_hp = perturb.parse_hp(str(p.center_y_hp))
    cpar = complex(p.c_re, p.c_im)
    ref = perturb.compute_reference(
        p.fractal, cx_hp, cy_hp, p.max_iter, p.escape_radius, c_param=cpar, span=p.span, width=vp.width, token=token
    )
    totals: dict[str, int] = {"glitches_detected": 0, "rebased_pixels": 0, "rebases": 0}
    info: dict[str, Any] = {}
    mus, insides = [], []
    for r0, r1 in _bands(vp):
        token.check()
        du, dv = vp.offsets(r0, r1)
        mu, ins, info = perturb.perturbation_field(
            p.fractal,
            du,
            dv,
            p.max_iter,
            p.escape_radius,
            smooth=p.smooth,
            token=token,
            use_fast=use_jit,
            reference=ref,
        )
        for k in totals:
            totals[k] += info[k]
        mus.append(mu)
        insides.append(ins)
        token.progress(r1 / vp.height)
    meta.update(
        engine="perturbation" + ("+numba" if use_jit else "+numpy"),
        precision_ok=True,
        perturbation={**info, **totals},
    )
    return Field(ESCAPE, np.concatenate(mus).astype(np.float32), np.concatenate(insides), p.max_iter, meta=meta)


def _escape(p: FractalParams, vp: Viewport, token: CancelToken, use_jit: bool, meta: dict[str, Any]) -> Field:
    power = float(p.power) if p.fractal in FREE_DEGREE else 2.0
    c_param = complex(p.c_re, p.c_im)
    phoenix_p = complex(p.phoenix_re, p.phoenix_im)

    def fn(g: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        if use_jit:
            return jit.escape_jit(
                p.fractal,
                g,
                p.max_iter,
                p.escape_radius,
                power=power,
                c_param=c_param,
                phoenix_p=phoenix_p,
                smooth=p.smooth,
            )
        return escape_field(
            p.fractal,
            g,
            p.max_iter,
            p.escape_radius,
            power=power,
            c_param=c_param,
            phoenix_p=phoenix_p,
            smooth=p.smooth,
            token=token,
        )

    mu, inside = _banded(vp, fn, token)
    return Field(ESCAPE, mu.astype(np.float32), inside, p.max_iter, meta=meta)


def _newton(p: FractalParams, vp: Viewport, token: CancelToken, use_jit: bool, meta: dict[str, Any]) -> Field:
    degree = int(p.newton_degree)
    relax = complex(p.relax_re, p.relax_im)

    def fn(g: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        if use_jit:
            return jit.newton_jit(g, degree, p.max_iter, relax)
        return newton_field(g, degree, p.max_iter, relax, token=token)

    it, root, not_converged = _banded(vp, fn, token)
    meta["roots"] = degree
    return Field(NEWTON, it.astype(np.float32), not_converged, p.max_iter, extra=root, meta=meta)


def _lyapunov(p: FractalParams, vp: Viewport, token: CancelToken, use_jit: bool, meta: dict[str, Any]) -> Field:
    validate_sequence(p.lyapunov_seq)

    def fn(g: np.ndarray) -> tuple[np.ndarray]:
        if use_jit:
            return (jit.lyapunov_jit(g.real, g.imag, p.lyapunov_seq, p.max_iter),)
        return (lyapunov_field(g.real, g.imag, p.lyapunov_seq, p.max_iter, token=token),)

    (lam,) = _banded(vp, fn, token)
    inside = ~(lam < 0)  # chaotic or undefined (NaN) exponent
    return Field(LYAPUNOV, lam.astype(np.float32), inside, p.max_iter, meta=meta)


def _mask(p: FractalParams, vp: Viewport, token: CancelToken, meta: dict[str, Any]) -> Field:
    fam = p.fractal
    if fam == "sierpinski":
        m = geometric.sierpinski_mask(vp, p.depth)
    elif fam == "carpet":
        m = geometric.carpet_mask(vp, p.depth)
    elif fam == "cantor":
        m = geometric.cantor_dust_mask(vp, p.depth)
    elif fam == "koch":
        pts = geometric.koch_points(p.depth)
        m = geometric.rasterize_polyline(vp, pts, token)
        if p.fill:
            m |= geometric.fill_polygon(vp, pts)
    else:
        m = geometric.rasterize_polyline(vp, geometric.dragon_points(p.depth), token)
    # colour coordinate from the absolute position (consistent across tiles and zoom levels)
    _, y = vp.grid()
    home = registry.get(fam)["view"]
    grad = np.clip((y - (home["center_y"] - home["span"] / 2)) / home["span"], 0.0, 1.0)
    return Field(MASK, grad.astype(np.float32), m, 0, meta=meta)


def _density(p: FractalParams, vp: Viewport, token: CancelToken, meta: dict[str, Any]) -> Field:
    hist = geometric.ifs_histogram(vp, points=int(p.points), seed=int(p.seed), token=token)
    meta["points"] = int(p.points)
    return Field(DENSITY, np.log1p(hist.astype(np.float64)).astype(np.float32), hist > 0, 0, meta=meta)
