"""Reference interpreter of formula syntax trees over NumPy complex arrays.

Shared by the iteration loop (:mod:`.evaluator`) and by the JIT compiler, which
evaluates pixel-independent sub-trees with it so that both engines see
bit-identical constants.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping

import numpy as np

from .parser import Binary, Call, FormulaError, Node, Num, Unary, Var

#: integer exponents up to this bound use exact repeated multiplication (the JIT uses the same bound)
MAX_INT_POWER = 64

Env = Mapping[str, np.ndarray | complex]
Compiled = Callable[[Env], np.ndarray | complex]

_FUNCS: dict[str, Callable] = {
    "sin": np.sin,
    "cos": np.cos,
    "tan": np.tan,
    "sinh": np.sinh,
    "cosh": np.cosh,
    "tanh": np.tanh,
    "exp": np.exp,
    "log": np.log,
    "sqrt": np.sqrt,
    "abs": lambda z: np.abs(z) + 0j,
    "conj": np.conj,
    "re": lambda z: np.real(z) + 0j,
    "im": lambda z: np.imag(z) + 0j,
    "arg": lambda z: np.angle(z) + 0j,
    "recip": lambda z: 1.0 / z,
}


def _int_power(base: np.ndarray | complex, k: int) -> np.ndarray | complex:
    """``base**k`` by binary exponentiation; the multiplication order is mirrored by the JIT kernel."""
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


def power(a: np.ndarray | complex, b: np.ndarray | complex) -> np.ndarray | complex:
    """``a**b``: exact repeated multiplication for small integer exponents, ``np.power`` otherwise."""
    if isinstance(b, complex) and b.imag == 0 and float(b.real).is_integer() and abs(b.real) <= MAX_INT_POWER:
        return _int_power(a, int(b.real))
    return np.power(a, b)


def compile_node(node: Node) -> Compiled:
    """Turn an AST into nested closures ``f(env)`` evaluated with NumPy (the reference semantics)."""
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
            return lambda env: power(fs[0](env), fs[1](env))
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
                return lambda env: power(fa(env), exp)

            def pw(env: Env) -> np.ndarray | complex:
                e = fb(env)
                return power(fa(env), e if isinstance(e, np.ndarray) else complex(e))

            return pw
    raise FormulaError("formula_invalid_expression")
