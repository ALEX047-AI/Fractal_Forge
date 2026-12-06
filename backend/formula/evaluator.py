"""Vectorised evaluation of parsed formulas over NumPy complex arrays."""
from __future__ import annotations

import logging
from typing import Callable, Mapping

import numpy as np

from ..core.cancel import NEVER, CancelToken
from .parser import Binary, Call, FormulaError, Node, Num, Unary, Var, collect, degree_in_z, parse, to_text

_log = logging.getLogger("fractalforge.formula")

Env = Mapping[str, np.ndarray | complex]
Compiled = Callable[[Env], np.ndarray | complex]

_FUNCS: dict[str, Callable] = {
    "sin": np.sin, "cos": np.cos, "tan": np.tan, "sinh": np.sinh, "cosh": np.cosh, "tanh": np.tanh,
    "exp": np.exp, "log": np.log, "sqrt": np.sqrt,
    "abs": lambda z: np.abs(z) + 0j, "conj": np.conj,
    "re": lambda z: np.real(z) + 0j, "im": lambda z: np.imag(z) + 0j,
    "arg": lambda z: np.angle(z) + 0j, "recip": lambda z: 1.0 / z,
}


def _int_power(base, k: int):
    if k == 0:
        return np.ones_like(base) if isinstance(base, np.ndarray) else 1 + 0j
    neg = k < 0
    k = abs(k)
    result = None
    b = base
    while k:
        if k & 1:
            result = b if result is None else result * b
        k >>= 1
        if k:
            b = b * b
    return 1.0 / result if neg else result


def _power(a, b):
    if isinstance(b, complex) and b.imag == 0 and float(b.real).is_integer() and abs(b.real) <= 64:
        return _int_power(a, int(b.real))
    return np.power(a, b)


def compile_node(node: Node) -> Compiled:
    """Turn an AST into nested closures (constant sub-trees are folded)."""
    if isinstance(node, Num):
        v = complex(node.value)
        return lambda env: v
    if isinstance(node, Var):
        name = node.name
        return lambda env: env[name]
    if isinstance(node, Unary):
        f = compile_node(node.arg)
        return lambda env: -f(env)
    if isinstance(node, Call):
        fs = [compile_node(a) for a in node.args]
        if node.name == "pow":
            return lambda env: _power(fs[0](env), fs[1](env))
        fn = _FUNCS[node.name]
        f0 = fs[0]
        return lambda env: fn(f0(env))
    if isinstance(node, Binary):
        fa, fb = compile_node(node.a), compile_node(node.b)
        op = node.op
        if op == "+":
            return lambda env: fa(env) + fb(env)
        if op == "-":
            return lambda env: fa(env) - fb(env)
        if op == "*":
            return lambda env: fa(env) * fb(env)
        if op == "/":
            return lambda env: fa(env) / fb(env)
        if op == "^":
            if isinstance(node.b, Num):
                exp = complex(node.b.value)
                return lambda env: _power(fa(env), exp)
            def pw(env):
                e = fb(env)
                return _power(fa(env), e if isinstance(e, np.ndarray) else complex(e))
            return pw
    raise FormulaError("Некорректное выражение")


def analyze(src: str, params: Mapping[str, complex] | None = None) -> dict:
    """Validate a formula and describe it. Raises FormulaError on invalid input."""
    names = set((params or {}).keys())
    node = parse(src, names)
    variables, functions, count = collect(node)
    unused = sorted(names - variables)
    deg = degree_in_z(node)
    warnings = []
    if "z" not in variables:
        warnings.append("Формула не зависит от z — итерации не будут меняться")
    if deg is not None and deg <= 1 and "z" in variables:
        warnings.append("Формула линейна по z: фрактальная граница маловероятна")
    return {
        "ok": True,
        "canonical": to_text(node),
        "variables": sorted(variables),
        "functions": sorted(functions),
        "nodes": count,
        "degree": deg,
        "unused_params": unused,
        "warnings": warnings,
    }


def formula_field(src: str, grid: np.ndarray, mode: str = "mandelbrot", max_iter: int = 200,
                  escape_radius: float = 4.0, c_param: complex = 0j,
                  params: Mapping[str, complex] | None = None, smooth: bool = True,
                  token: CancelToken = NEVER, engine: str = "numpy") -> tuple[np.ndarray, np.ndarray, dict]:
    """Iterate ``z <- f(z, c)`` on a grid. Returns (mu, inside, info).

    ``engine``: ``"numpy"`` — the reference interpreter below; ``"auto"`` — the
    Numba kernel compiled from the AST (:mod:`.compiler`) with a logged fallback to
    the interpreter; ``"numba"`` — the kernel or an exception (used by tests).
    ``info["engine"]`` reports what was used.
    """
    if mode not in ("mandelbrot", "julia"):
        raise FormulaError("Режим формулы должен быть mandelbrot или julia")
    params = {k: complex(v) for k, v in (params or {}).items()}
    info = analyze(src, params)
    node = parse(src, set(params))
    f = compile_node(node)
    deg = info["degree"]
    degree = deg if (deg is not None and deg > 1) else None
    info["smooth_degree"] = degree

    if engine in ("auto", "numba"):
        from . import compiler

        try:
            mu, inside, jinfo = compiler.evaluate(node, grid, mode, max_iter, escape_radius, complex(c_param),
                                                  params, degree if smooth else None)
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

    shape = grid.shape
    pix = grid.astype(np.complex128).ravel()
    if mode == "julia":
        z = pix.copy()
        c: np.ndarray | complex = complex(c_param)
    else:
        z = np.zeros_like(pix)
        c = pix.copy()
    idx = np.arange(pix.size)
    mu = np.full(pix.size, np.nan)
    r2 = escape_radius ** 2
    log_r = np.log(escape_radius)
    with np.errstate(all="ignore"):
        for i in range(1, max_iter + 1):
            env = {"z": z, "c": c, "pixel": pix[idx], **params}
            z = f(env)
            if not isinstance(z, np.ndarray):
                z = np.full(idx.size, complex(z))
            m2 = z.real * z.real + z.imag * z.imag
            esc = ~(m2 <= r2)
            if esc.any():
                ids = idx[esc]
                if smooth and degree:
                    mz = m2[esc]
                    val = np.full(ids.size, float(i))
                    ok = np.isfinite(mz) & (mz > 1)
                    nu = np.log(np.maximum(0.5 * np.log(mz[ok]) / log_r, 1e-300)) / np.log(degree)
                    val[ok] = i + 1 - nu
                    mu[ids] = np.maximum(val, 0)
                else:
                    mu[ids] = float(i)
                keep = ~esc
                idx = idx[keep]
                z = z[keep]
                if isinstance(c, np.ndarray):
                    c = c[keep]
                if idx.size == 0:
                    break
            if i % 4 == 0:
                token.check()
    inside = np.zeros(pix.size, dtype=bool)
    inside[idx] = True
    return mu.reshape(shape), inside.reshape(shape), info
