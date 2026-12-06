"""Formula analysis and the escape-time iteration ``z <- f(z, c)`` of user formulas."""

from __future__ import annotations

import logging
from collections.abc import Mapping
from typing import Any

import numpy as np

from ..core.cancel import NEVER, CancelToken
from ..core.escape import smooth_count
from ..errors import render
from . import compiler
from .interpreter import compile_node
from .parser import FormulaError, Node, collect, degree_in_z, parse, to_text

MODES = ("mandelbrot", "julia")
#: the interpreter checks the cancel token every this many iterations
_CHECK_EVERY = 4

_log = logging.getLogger("fractalforge.formula")


def analyze(src: str, params: Mapping[str, complex] | None = None, lang: str = "ru") -> dict[str, Any]:
    """Validate a formula and describe it; raises :class:`FormulaError` on invalid input.

    ``warnings`` are rendered in ``lang``; ``warning_codes`` are their catalogue codes.
    """
    names = set((params or {}).keys())
    return _describe(parse(src, names), names, lang)


def _describe(node: Node, names: set[str], lang: str = "ru") -> dict[str, Any]:
    variables, functions, count = collect(node)
    deg = degree_in_z(node)
    codes = []
    if "z" not in variables:
        codes.append("formula_warn_no_z")
    elif deg is not None and deg <= 1:
        codes.append("formula_warn_linear")
    return {
        "ok": True,
        "canonical": to_text(node),
        "variables": sorted(variables),
        "functions": sorted(functions),
        "nodes": count,
        "degree": deg,
        "unused_params": sorted(names - variables),
        "warnings": [render(c, lang) for c in codes],
        "warning_codes": codes,
    }


def formula_field(
    src: str,
    grid: np.ndarray,
    mode: str = "mandelbrot",
    max_iter: int = 200,
    escape_radius: float = 4.0,
    *,
    c_param: complex = 0j,
    params: Mapping[str, complex] | None = None,
    smooth: bool = True,
    token: CancelToken = NEVER,
    engine: str = "numpy",
) -> tuple[np.ndarray, np.ndarray, dict[str, Any]]:
    """Iterate ``z <- f(z, c)`` on a grid. Returns ``(mu, inside, info)``.

    ``mode="mandelbrot"``: z0 = 0, c = pixel; ``"julia"``: z0 = pixel, c = ``c_param``.
    The smooth count uses the polynomial degree in z when it is > 1, otherwise
    integer escape steps are returned.  ``engine``: ``"numpy"`` — the reference
    interpreter; ``"auto"`` — the Numba kernel compiled from the AST
    (:mod:`.compiler`) with a logged fallback to the interpreter; ``"numba"`` —
    the kernel or an exception (used by tests).  ``info["engine"]`` reports what was used.
    """
    if mode not in MODES:
        raise FormulaError("formula_mode_invalid")
    params = {k: complex(v) for k, v in (params or {}).items()}
    node = parse(src, set(params))
    info = _describe(node, set(params))
    deg = info["degree"]
    degree = deg if (deg is not None and deg > 1) else None
    info["smooth_degree"] = degree

    if engine in ("auto", "numba"):
        try:
            mu, inside, jinfo = compiler.evaluate(
                node,
                grid,
                mode,
                max_iter=max_iter,
                escape_radius=escape_radius,
                c_param=complex(c_param),
                params=params,
                smooth_degree=degree if smooth else None,
            )
            info.update(jinfo, engine="numba")
            return mu, inside, info
        except Exception as exc:
            if engine == "numba":
                raise
            reason = f"{type(exc).__name__}: {exc}"[:300]
            if compiler.AVAILABLE:
                _log.warning("formula JIT not used (%s); falling back to the NumPy interpreter", reason)
            info["engine_reason"] = reason
    info["engine"] = "numpy"
    mu, inside = _interpret(
        node, grid, mode, max_iter, escape_radius, complex(c_param), params, degree if smooth else None, token
    )
    return mu, inside, info


def _interpret(  # noqa: PLR0917 - private helper of formula_field
    node: Node,
    grid: np.ndarray,
    mode: str,
    max_iter: int,
    escape_radius: float,
    c_param: complex,
    params: dict[str, complex],
    smooth_degree: float | None,
    token: CancelToken,
) -> tuple[np.ndarray, np.ndarray]:
    """NumPy reference iteration with active-set compaction (escaped pixels leave the arrays)."""
    f = compile_node(node)
    shape = grid.shape
    pix = grid.astype(np.complex128).ravel()
    if mode == "julia":
        z = pix.copy()
        c: np.ndarray | complex = c_param
    else:
        z = np.zeros_like(pix)
        c = pix.copy()
    idx = np.arange(pix.size)
    mu = np.full(pix.size, np.nan)
    r2 = escape_radius**2
    log_r = np.log(escape_radius)
    log_d = np.log(smooth_degree) if smooth_degree else None
    with np.errstate(all="ignore"):
        for i in range(1, max_iter + 1):
            z = f({"z": z, "c": c, "pixel": pix[idx], **params})
            if not isinstance(z, np.ndarray):
                z = np.full(idx.size, complex(z))
            m2 = z.real * z.real + z.imag * z.imag
            esc = ~(m2 <= r2)  # also catches NaN / inf
            if esc.any():
                mu[idx[esc]] = smooth_count(m2[esc], i, log_r, log_d) if log_d is not None else float(i)
                keep = ~esc
                idx = idx[keep]
                z = z[keep]
                if isinstance(c, np.ndarray):
                    c = c[keep]
                if idx.size == 0:
                    break
            if i % _CHECK_EVERY == 0:
                token.check()
    inside = np.zeros(pix.size, dtype=bool)
    inside[idx] = True
    return mu.reshape(shape), inside.reshape(shape)
