"""Compilation of *validated* formula syntax trees into Numba kernels.

The NumPy interpreter in :mod:`backend.formula.interpreter` is the reference.  This
module produces a parallel Numba kernel computing the same iteration with the
same floating-point operations, ~an order of magnitude faster.

Safety argument
---------------
User text is never executed and never copied into generated code:

1. The user's string is only ever read by :func:`backend.formula.parser.parse`
   (a hand-written tokenizer + recursive-descent parser with a whitelist of
   functions and variables and hard limits on length, tokens, nodes and depth).
   Its output is a tree of five dataclasses: ``Num``, ``Var``, ``Unary``,
   ``Binary``, ``Call``.
2. :class:`_Gen` is a *total* function from that closed grammar to source text.
   Every emitted line is a fixed template from this file whose only holes are
   identifiers built here from integers (``t3r``, ``u0i``) or fixed names
   (``zr``, ``cr``, ``px``…).  Operators come from fixed tables, functions are
   looked up in ``_CALLS`` (the user's name is a dict *key*, the emitted text is
   the dict *value*), variables in ``_VARYING``.  Anything else — an unknown
   node type, operator, function or variable — raises :class:`CompileError`.
3. Numbers never appear in the source: every sub-tree that does not depend on
   the pixel (literals, parameters, ``c`` in Julia mode, and any expression of
   them) is *hoisted*: evaluated in Python by the reference interpreter and
   passed to the kernel at run time in a float array (``kr``/``ki``).  The
   only numeric literals in the source are constants of this module
   (``0.0``, ``1.0``, ``0.5``, ``1e-300``) and slot indices.  Hence ``1e999``,
   ``nan`` or long digit strings cannot reach the code generator as text.
4. Defence in depth: before ``exec`` the generated text is parsed with Python's
   :mod:`ast` and audited — only a small set of node types, names that either
   belong to the namespace or match the generator's identifier pattern,
   numeric constants, and a fixed list of attributes are allowed; no strings.
5. ``exec`` runs with ``__builtins__ = {}`` in a namespace that contains only
   NumPy, ``math``, ``prange``, ``range``/``float``/``max`` and the helper
   functions below; the result is immediately compiled by Numba's ``njit``
   (nopython mode — no Python objects at run time).

Bit-compatibility with the interpreter
--------------------------------------
* ``+``, ``-``, negation and conjugation are exact in both.
* Complex ``*`` follows NumPy's loop: on CPUs where NumPy's SIMD loop uses fused
  multiply-add, the kernel uses ``llvm.fma`` in the same arrangement (detected
  once by :func:`_probe_numpy_cmul`).
* Complex ``/`` copies NumPy's Smith-style ``CDOUBLE_divide`` loop.
* ``^`` with a pixel-independent exponent copies ``interpreter.power`` (binary
  exponentiation for integer exponents up to 64), otherwise NumPy's ``nc_pow``.
* ``sin``, ``exp``, ``log`` … use Numba's ``cmath`` implementations; they may
  differ from NumPy's by a few ulp, so for such formulas results agree to
  rounding but chaotic orbits can occasionally escape one iteration apart.
"""

from __future__ import annotations

import ast as _pyast
import hashlib
import logging
import math
import re
import threading
import time
from collections import OrderedDict
from collections.abc import Mapping
from dataclasses import dataclass
from fractions import Fraction

import numpy as np

from ..core import jit as _core_jit
from .interpreter import MAX_INT_POWER, compile_node
from .parser import Binary, Call, Node, Num, Unary, Var

log = logging.getLogger("fractalforge.formula.jit")

AVAILABLE = _core_jit.AVAILABLE
REASON = _core_jit.REASON
CACHE_SIZE = 32


class CompileError(Exception):
    """The tree cannot be compiled (the caller falls back to the interpreter)."""


# ------------------------------------------------------------------ fixed tables

#: user function name -> helper identifier in the kernel namespace (1-argument functions)
_CALLS: dict[str, str] = {
    "sin": "h_sin",
    "cos": "h_cos",
    "tan": "h_tan",
    "sinh": "h_sinh",
    "cosh": "h_cosh",
    "tanh": "h_tanh",
    "exp": "h_exp",
    "log": "h_log",
    "sqrt": "h_sqrt",
    "abs": "h_abs",
    "conj": "h_conj",
    "re": "h_re",
    "im": "h_im",
    "arg": "h_arg",
    "recip": "h_recip",
}
#: binary operators that are emitted inline (exact in IEEE arithmetic)
_INLINE: dict[str, str] = {"+": "+", "-": "-"}
#: binary operators implemented by helpers
_HELPER_BIN: dict[str, str] = {"*": "h_mul", "/": "h_div"}
#: variables that vary from pixel to pixel, per mode -> fixed local identifiers
_VARYING: dict[str, dict[str, tuple[str, str]]] = {
    "mandelbrot": {"z": ("zr", "zi"), "c": ("cr", "ci"), "pixel": ("px", "py")},
    "julia": {"z": ("zr", "zi"), "pixel": ("px", "py")},
}
_INIT: dict[str, tuple[str, ...]] = {
    "mandelbrot": ("zr = 0.0", "zi = 0.0", "cr = px", "ci = py"),
    "julia": ("zr = px", "zi = py"),
}

_TEMPLATE = """\
def ff_kernel(gr, gi, kr, ki, max_iter, r2, log_r, log_d, smooth_on):
    n = gr.size
    mu = np.empty(n, dtype=np.float64)
{hoist}
    for k in prange(n):
        px = gr[k]
        py = gi[k]
{init}
        res = np.nan
        for it in range(1, max_iter + 1):
{body}
            m2 = zr * zr + zi * zi
            if not (m2 <= r2):
                if smooth_on and m2 > 1.0 and math.isfinite(m2):
                    nu = math.log(max(0.5 * math.log(m2) / log_r, 1e-300)) / log_d
                    v = it + 1 - nu
                    res = v if v > 0.0 else 0.0
                else:
                    res = float(it)
                break
        mu[k] = res
    return mu
"""

_IDENT = re.compile(r"^(?:[tu]\d{1,4}[ri]|zr|zi|cr|ci|px|py)$")


# ------------------------------------------------------------------ code generator


def _varying(node: Node, mode: str) -> bool:
    if isinstance(node, Num):
        return False
    if isinstance(node, Var):
        return node.name in _VARYING[mode]
    if isinstance(node, Unary):
        return _varying(node.arg, mode)
    if isinstance(node, Binary):
        return _varying(node.a, mode) or _varying(node.b, mode)
    if isinstance(node, Call):
        return any(_varying(a, mode) for a in node.args)
    raise CompileError("unknown node type")


class _Gen:
    """Total map from the formula AST to kernel source lines (see module docstring)."""

    def __init__(self, mode: str) -> None:
        if mode not in _VARYING:
            raise CompileError("unknown mode")
        self.mode = mode
        self.lines: list[str] = []
        self.hoisted: list[Node] = []
        self.ntemp = 0

    # identifiers are produced only here, from integers
    def _temp(self) -> tuple[str, str]:
        n = int(self.ntemp)
        self.ntemp += 1
        return f"t{n}r", f"t{n}i"

    def _emit(self, line: str) -> None:
        self.lines.append(line)

    def _call2(self, helper: str, a: tuple[str, str], b: tuple[str, str]) -> tuple[str, str]:
        d = self._temp()
        self._emit(f"{d[0]}, {d[1]} = {helper}({a[0]}, {a[1]}, {b[0]}, {b[1]})")
        return d

    def _call1(self, helper: str, a: tuple[str, str]) -> tuple[str, str]:
        d = self._temp()
        self._emit(f"{d[0]}, {d[1]} = {helper}({a[0]}, {a[1]})")
        return d

    def operand(self, node: Node) -> tuple[str, str]:
        if not _varying(node, self.mode):
            j = len(self.hoisted)
            self.hoisted.append(node)
            return f"u{j}r", f"u{j}i"
        if isinstance(node, Var):
            return _VARYING[self.mode][node.name]
        if isinstance(node, Unary):
            if node.op != "-":
                raise CompileError("unknown unary operator")
            a = self.operand(node.arg)
            d = self._temp()
            self._emit(f"{d[0]} = -{a[0]}")
            self._emit(f"{d[1]} = -{a[1]}")
            return d
        if isinstance(node, Binary):
            if node.op == "^":
                return self.power(node.a, node.b)
            if node.op in _INLINE:
                sym = _INLINE[node.op]
                a, b = self.operand(node.a), self.operand(node.b)
                d = self._temp()
                self._emit(f"{d[0]} = {a[0]} {sym} {b[0]}")
                self._emit(f"{d[1]} = {a[1]} {sym} {b[1]}")
                return d
            if node.op in _HELPER_BIN:
                a, b = self.operand(node.a), self.operand(node.b)
                return self._call2(_HELPER_BIN[node.op], a, b)
            raise CompileError("unknown binary operator")
        if isinstance(node, Call):
            if node.name == "pow" and len(node.args) == 2:
                return self.power(node.args[0], node.args[1])
            if node.name in _CALLS and len(node.args) == 1:
                return self._call1(_CALLS[node.name], self.operand(node.args[0]))
            raise CompileError("unknown function")
        raise CompileError("unknown node type")

    def power(self, base: Node, exponent: Node) -> tuple[str, str]:
        """Same decisions as ``interpreter.power`` (the caller's ``base`` is pixel-dependent
        whenever this is reached, because fully uniform trees are hoisted)."""
        if isinstance(exponent, Num):
            v = complex(exponent.value)
            if v.imag == 0 and float(v.real).is_integer() and abs(v.real) <= MAX_INT_POWER:
                return self._unrolled_power(self.operand(base), int(v.real))
        b = self.operand(base)
        e = self.operand(exponent)
        helper = "h_npow" if _varying(exponent, self.mode) else "h_ipow"
        return self._call2(helper, b, e)

    def _unrolled_power(self, b: tuple[str, str], k: int) -> tuple[str, str]:
        """Mirror of ``interpreter._int_power``: identical multiplication order."""
        if k == 0:
            d = self._temp()
            self._emit(f"{d[0]} = 1.0")
            self._emit(f"{d[1]} = 0.0")
            return d
        neg = k < 0
        k = abs(k)
        result: tuple[str, str] | None = None
        while k:
            if k & 1:
                result = b if result is None else self._call2("h_mul", result, b)
            k >>= 1
            if k:
                b = self._call2("h_mul", b, b)
        assert result is not None
        if neg:
            d = self._temp()
            self._emit(f"{d[0]}, {d[1]} = h_div(1.0, 0.0, {result[0]}, {result[1]})")
            return d
        return result

    def source(self, root: Node) -> str:
        out = self.operand(root)
        self._emit(f"zr = {out[0]}")
        self._emit(f"zi = {out[1]}")
        hoist = [f"u{j}r = kr[{j}]" for j in range(len(self.hoisted))]
        hoist += [f"u{j}i = ki[{j}]" for j in range(len(self.hoisted))]

        def ind(lines: list[str] | tuple[str, ...], n: int) -> str:
            return "\n".join(" " * n + s for s in lines) if lines else " " * n + "pass"

        return _TEMPLATE.format(hoist=ind(hoist, 4), init=ind(_INIT[self.mode], 8), body=ind(self.lines, 12))


def generate(node: Node, mode: str) -> tuple[str, list[Node]]:
    """Kernel source text and the list of hoisted (pixel-independent) sub-trees."""
    g = _Gen(mode)
    src = g.source(node)
    audit(src)
    return src, g.hoisted


# ------------------------------------------------------------------ audit of generated text

_ALLOWED_NODES = (
    _pyast.Module,
    _pyast.FunctionDef,
    _pyast.arguments,
    _pyast.arg,
    _pyast.Assign,
    _pyast.Tuple,
    _pyast.Name,
    _pyast.Load,
    _pyast.Store,
    _pyast.Call,
    _pyast.Attribute,
    _pyast.Constant,
    _pyast.BinOp,
    _pyast.UnaryOp,
    _pyast.Compare,
    _pyast.If,
    _pyast.For,
    _pyast.Break,
    _pyast.Return,
    _pyast.BoolOp,
    _pyast.And,
    _pyast.Not,
    _pyast.USub,
    _pyast.Add,
    _pyast.Sub,
    _pyast.Mult,
    _pyast.Div,
    _pyast.Gt,
    _pyast.LtE,
    _pyast.IfExp,
    _pyast.keyword,
    _pyast.Subscript,
    _pyast.Expr,
    _pyast.Pass,
)
_ALLOWED_ATTRS = {
    ("np", "empty"),
    ("np", "float64"),
    ("np", "nan"),
    ("math", "isfinite"),
    ("math", "log"),
    ("gr", "size"),
}
_FIXED_NAMES = {
    "ff_kernel",
    "gr",
    "gi",
    "kr",
    "ki",
    "max_iter",
    "r2",
    "log_r",
    "log_d",
    "smooth_on",
    "n",
    "mu",
    "k",
    "res",
    "it",
    "m2",
    "nu",
    "v",
    "np",
    "math",
    "prange",
    "range",
    "float",
    "max",
    "h_mul",
    "h_div",
    "h_ipow",
    "h_npow",
    *(_CALLS.values()),
}


def audit(src: str) -> None:
    """Reject generated text that is not of the expected shape (defence in depth)."""
    tree = _pyast.parse(src, mode="exec")
    funcs = [n for n in tree.body if isinstance(n, _pyast.FunctionDef)]
    if len(tree.body) != 1 or len(funcs) != 1 or funcs[0].name != "ff_kernel" or funcs[0].decorator_list:
        raise CompileError("generated code has an unexpected shape")
    for n in _pyast.walk(tree):
        if not isinstance(n, _ALLOWED_NODES):
            raise CompileError(f"generated code contains {type(n).__name__}")
        if isinstance(n, _pyast.Name) and n.id not in _FIXED_NAMES and not _IDENT.match(n.id):
            raise CompileError("generated code contains an unexpected name")
        if isinstance(n, _pyast.arg) and n.arg not in _FIXED_NAMES:
            raise CompileError("generated code contains an unexpected argument")
        if isinstance(n, _pyast.Attribute) and not (
            isinstance(n.value, _pyast.Name) and (n.value.id, n.attr) in _ALLOWED_ATTRS
        ):
            raise CompileError("generated code contains an unexpected attribute")
        if isinstance(n, _pyast.Constant) and (isinstance(n.value, bool) or not isinstance(n.value, (int, float))):
            raise CompileError("generated code contains a non-numeric constant")
        if isinstance(n, _pyast.keyword) and n.arg != "dtype":
            raise CompileError("generated code contains an unexpected keyword")


# ------------------------------------------------------------------ NumPy multiply probe


def _probe_numpy_cmul() -> str:
    """Return "fma" if NumPy's complex array multiply uses fused multiply-add on this
    CPU, "plain" if it uses separately rounded products (exact check via fractions)."""

    def fma(a: float, b: float, c: float) -> float:
        return float(Fraction(a) * Fraction(b) + Fraction(c))

    rng = np.random.default_rng(12345)
    n = 64
    a = rng.normal(size=n) + 1j * rng.normal(size=n)
    b = rng.normal(size=n) + 1j * rng.normal(size=n)
    p = a * b
    fma_ok = plain_ok = True
    for k in range(n):
        ar, ai, br, bi = float(a[k].real), float(a[k].imag), float(b[k].real), float(b[k].imag)
        got = (float(p[k].real), float(p[k].imag))
        if got != (fma(ar, br, -(ai * bi)), fma(ar, bi, ai * br)):
            fma_ok = False
        if got != (ar * br - ai * bi, ar * bi + ai * br):
            plain_ok = False
    if fma_ok and not plain_ok:
        return "fma"
    if plain_ok:
        return "plain"
    return "unknown"


# ------------------------------------------------------------------ Numba helpers

_NS: dict | None = None
_SIG = "float64[::1](float64[::1], float64[::1], float64[::1], float64[::1], int64, float64, float64, float64, boolean)"
CMUL = "n/a"

if AVAILABLE:
    try:
        import cmath

        from llvmlite import ir as _llir
        from numba import njit, prange
        from numba.core import types as _nbt
        from numba.extending import intrinsic

        _J = {"cache": False, "fastmath": False, "error_model": "numpy"}

        @intrinsic
        def _fma(typingctx, a, b, c):  # pragma: no cover - compiled code
            sig = _nbt.float64(_nbt.float64, _nbt.float64, _nbt.float64)

            def codegen(context, builder, signature, args):
                dbl = _llir.DoubleType()
                fn = builder.module.declare_intrinsic("llvm.fma", [dbl], _llir.FunctionType(dbl, [dbl, dbl, dbl]))
                return builder.call(fn, args)

            return sig, codegen

        @njit(**_J)
        def h_mul_plain(ar, ai, br, bi):
            return ar * br - ai * bi, ar * bi + ai * br

        @njit(**_J)
        def h_mul_fma(ar, ai, br, bi):
            return _fma(ar, br, -(ai * bi)), _fma(ar, bi, ai * br)

        @njit(**_J)
        def h_div(ar, ai, br, bi):
            """NumPy ``CDOUBLE_divide`` (Smith's algorithm with a reciprocal)."""
            abr = abs(br)
            abi = abs(bi)
            if abr >= abi:
                if abr == 0.0 and abi == 0.0:
                    return ar / abr, ai / abr
                rat = bi / br
                scl = 1.0 / (br + bi * rat)
                return (ar + ai * rat) * scl, (ai - ar * rat) * scl
            rat = br / bi
            scl = 1.0 / (bi + br * rat)
            return (ar * rat + ai) * scl, (ai * rat - ar) * scl

        @njit(**_J)
        def h_npow(ar, ai, br, bi):
            """NumPy ``nc_pow`` (used by ``np.power`` on complex arrays)."""
            if br == 0.0 and bi == 0.0:
                return 1.0, 0.0
            if ar == 0.0 and ai == 0.0:
                if br > 0.0 and bi == 0.0:
                    return 0.0, 0.0
                return np.nan, np.nan
            if bi == 0.0 and abs(br) < 1e15 and math.floor(br) == br:
                n = int(br)
                if n == 1:
                    return ar, ai
                if n == 2:
                    return h_mul_plain(ar, ai, ar, ai)
                if n == 3:
                    sr, si = h_mul_plain(ar, ai, ar, ai)
                    return h_mul_plain(ar, ai, sr, si)
                if -100 < n < 100:
                    m = n if n > 0 else -n
                    aar, aai = 1.0, 0.0
                    pr, pim = ar, ai
                    mask = 1
                    while True:
                        if m & mask:
                            aar, aai = h_mul_plain(aar, aai, pr, pim)
                        mask <<= 1
                        if m < mask or mask <= 0:
                            break
                        pr, pim = h_mul_plain(pr, pim, pr, pim)
                    if br < 0:
                        d = aar * aar + aai * aai
                        return (1.0 * aar + 0.0 * aai) / d, (0.0 * aar - 1.0 * aai) / d
                    return aar, aai
            lr = math.log(math.hypot(ar, ai))
            li = math.atan2(ai, ar)
            w = cmath.exp(complex(lr * br - li * bi, lr * bi + li * br))
            return w.real, w.imag

        def _make_ipow(mul):
            @njit(**_J)
            def h_ipow(ar, ai, er, ei):
                """``interpreter.power`` with a pixel-independent exponent."""
                if ei == 0.0 and math.floor(er) == er and abs(er) <= MAX_INT_POWER:
                    k = int(er)
                    if k == 0:
                        return 1.0, 0.0
                    neg = k < 0
                    if neg:
                        k = -k
                    have = False
                    rr, ri = 0.0, 0.0
                    br, bi = ar, ai
                    while k:
                        if k & 1:
                            if have:
                                rr, ri = mul(rr, ri, br, bi)
                            else:
                                rr, ri = br, bi
                                have = True
                        k >>= 1
                        if k:
                            br, bi = mul(br, bi, br, bi)
                    if neg:
                        return h_div(1.0, 0.0, rr, ri)
                    return rr, ri
                return h_npow(ar, ai, er, ei)

            return h_ipow

        def _cm(fn):
            @njit(**_J)
            def h(x, y):
                w = fn(complex(x, y))
                return w.real, w.imag

            return h

        def _make_abs(use_fma):
            @njit(**_J)
            def h_abs(x, y):
                """NumPy's SIMD ``CDOUBLE_absolute``: larger * sqrt(1 + ratio²), with NaN/inf rules."""
                re = abs(x)
                im = abs(y)
                rinf = re == np.inf
                iinf = im == np.inf
                if rinf:
                    im = np.inf
                if iinf:
                    re = np.inf
                if math.isnan(re):
                    im = np.nan
                if math.isnan(im):
                    re = np.nan
                larger = max(re, im)
                smaller = min(im, re)
                ratio = 0.0 if (larger == 0.0 or smaller == np.inf) else smaller / larger
                q = _fma(ratio, ratio, 1.0) if use_fma else ratio * ratio + 1.0
                return math.sqrt(q) * larger + 0.0, 0.0

            return h_abs

        @njit(**_J)
        def h_conj(x, y):
            return x, -y

        @njit(**_J)
        def h_re(x, y):
            return x + 0.0, 0.0

        @njit(**_J)
        def h_im(x, y):
            return y + 0.0, 0.0

        @njit(**_J)
        def h_arg(x, y):
            return math.atan2(y, x) + 0.0, 0.0

        @njit(**_J)
        def h_recip(x, y):
            return h_div(1.0, 0.0, x, y)

        CMUL = _probe_numpy_cmul()
        _mul = h_mul_fma if CMUL == "fma" else h_mul_plain
        _NS = {
            "__builtins__": {},
            "np": np,
            "math": math,
            "prange": prange,
            "range": range,
            "float": float,
            "max": max,
            "h_mul": _mul,
            "h_div": h_div,
            "h_npow": h_npow,
            "h_ipow": _make_ipow(_mul),
            "h_sin": _cm(cmath.sin),
            "h_cos": _cm(cmath.cos),
            "h_tan": _cm(cmath.tan),
            "h_sinh": _cm(cmath.sinh),
            "h_cosh": _cm(cmath.cosh),
            "h_tanh": _cm(cmath.tanh),
            "h_exp": _cm(cmath.exp),
            "h_log": _cm(cmath.log),
            "h_sqrt": _cm(cmath.sqrt),
            "h_abs": _make_abs(CMUL == "fma"),
            "h_conj": h_conj,
            "h_re": h_re,
            "h_im": h_im,
            "h_arg": h_arg,
            "h_recip": h_recip,
        }
        _NJIT = njit
    except Exception as exc:  # pragma: no cover - depends on the numba/llvmlite build
        AVAILABLE = False
        REASON = f"formula JIT unavailable: {exc}"
        _NS = None


# ------------------------------------------------------------------ cache + entry point


@dataclass
class _Entry:
    kernel: object | None
    compile_ms: float
    error: str | None = None


_CACHE: OrderedDict[str, _Entry] = OrderedDict()
_LOCK = threading.RLock()
STATS = {"hits": 0, "misses": 0, "failures": 0}


def cache_key(src: str, mode: str) -> str:
    """SHA-256 of the generated source — a canonical hash of the AST *shape*:
    trees that differ only in constants or parameter values share one kernel."""
    return hashlib.sha256(f"{mode}\n{CMUL}\n{src}".encode()).hexdigest()


def clear_cache() -> None:
    """Drop all compiled kernels (tests and benchmarks)."""
    with _LOCK:
        _CACHE.clear()


def _compile(src: str) -> object:
    ns = dict(_NS)  # fresh copy: the generated function can only see these names
    exec(compile(src, "<fractalforge-formula-kernel>", "exec"), ns)
    return _NJIT(_SIG, parallel=True, fastmath=False, cache=False, error_model="numpy")(ns["ff_kernel"])


def get_kernel(node: Node, mode: str) -> tuple[object, list[Node], dict]:
    """Return (kernel, hoisted sub-trees, info). Raises CompileError on failure."""
    if not AVAILABLE or _NS is None:
        raise CompileError(REASON)
    src, hoisted = generate(node, mode)
    key = cache_key(src, mode)
    with _LOCK:
        entry = _CACHE.get(key)
        if entry is not None:
            _CACHE.move_to_end(key)
            if entry.kernel is None:
                raise CompileError(entry.error or "compilation failed earlier")
            STATS["hits"] += 1
            return entry.kernel, hoisted, {}
        STATS["misses"] += 1
        t0 = time.perf_counter()
        try:
            kernel = _compile(src)
        except Exception as exc:  # pragma: no cover - only on numba internals failing
            STATS["failures"] += 1
            msg = f"{type(exc).__name__}: {exc}"[:300]
            log.warning("formula JIT compilation failed, using the NumPy interpreter: %s", msg)
            _CACHE[key] = _Entry(None, 0.0, msg)
            _trim()
            raise CompileError(msg) from exc
        ms = (time.perf_counter() - t0) * 1000
        _CACHE[key] = _Entry(kernel, ms)
        _trim()
        log.info("formula kernel compiled in %.0f ms (%d hoisted constants)", ms, len(hoisted))
        return kernel, hoisted, {"compile_ms": round(ms, 1)}


def _trim() -> None:
    while len(_CACHE) > CACHE_SIZE:
        _CACHE.popitem(last=False)


def evaluate(
    node: Node,
    grid: np.ndarray,
    mode: str,
    *,
    max_iter: int,
    escape_radius: float,
    c_param: complex,
    params: Mapping[str, complex],
    smooth_degree: float | None,
) -> tuple[np.ndarray, np.ndarray, dict]:
    """Iterate the compiled kernel over ``grid``. Same contract as ``formula_field``."""
    kernel, hoisted, info = get_kernel(node, mode)
    env: dict[str, complex] = {k: complex(v) for k, v in params.items()}
    if mode == "julia":
        env["c"] = complex(c_param)
    kr = np.zeros(max(1, len(hoisted)))
    ki = np.zeros(max(1, len(hoisted)))
    with np.errstate(all="ignore"):
        for j, sub in enumerate(hoisted):  # evaluated by the reference interpreter: identical scalars
            v = complex(compile_node(sub)(env))
            kr[j], ki[j] = v.real, v.imag
    flat = grid.astype(np.complex128).ravel()
    smooth_on = smooth_degree is not None
    log_d = float(np.log(smooth_degree)) if smooth_on else 1.0
    mu = kernel(
        np.ascontiguousarray(flat.real),
        np.ascontiguousarray(flat.imag),
        kr,
        ki,
        int(max_iter),
        float(escape_radius) ** 2,
        float(np.log(escape_radius)),
        log_d,
        bool(smooth_on),
    )
    mu = mu.reshape(grid.shape)
    return mu, np.isnan(mu), info
