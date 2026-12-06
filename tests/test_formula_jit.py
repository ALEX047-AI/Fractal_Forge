"""Formula JIT: safety of the code generator and equivalence with the NumPy interpreter."""

import logging

import numpy as np
import pytest

from backend.core import FractalParams, Viewport, compute_field
from backend.formula import FormulaError, compiler, formula_field, parse
from backend.formula.parser import Binary, Call, Num, Unary, Var

needs_jit = pytest.mark.skipif(not compiler.AVAILABLE, reason=f"formula JIT unavailable: {compiler.REASON}")


# ------------------------------------------------------------------ the parser is the only reader of user text


@pytest.mark.parametrize(
    "src",
    [
        "__import__('os')",
        "__import__('os').system('calc')",
        "z.__class__",
        "z.__class__.__mro__",
        "().__class__",
        "c.real",
        "z; import os",
        "exec('1')",
        "globals()",
        "z if c else z",
        "lambda: z",
        "[z for z in c]",
        "z @ c",
        "z & c",
        "z % c",
        "'z'",
        '"z"',
        "z\\nimport os",
        "#z",
        "1e999",
        "1e999*z + c",
        "9" * 400,
        "ẑ^2 + c",
        "z^٢ + c",
        "zé + c",
        "ｚ^2 + c",
        "z^2 + c\u200b",
        "ź^2 + c",
        "z^2 + с",  # Cyrillic с
    ],
)
def test_hostile_formulas_are_rejected_by_the_parser(src):
    with pytest.raises(FormulaError):
        parse(src)


def test_long_and_deep_expressions_are_bounded():
    with pytest.raises(FormulaError):
        parse("z+" * 200 + "c")
    with pytest.raises(FormulaError):
        parse("(" * 40 + "z" + ")" * 40)
    with pytest.raises(FormulaError):
        parse("sin(" * 40 + "z" + ")" * 40)
    with pytest.raises(FormulaError):
        parse("z" + "*z" * 130)

    # the largest accepted trees still generate small, audited code
    def deepest(make):
        n, last = 1, None
        while True:
            try:
                last = parse(make(n))
            except FormulaError:
                return last
            n += 1

    deep_calls = deepest(lambda n: "sin(" * n + "z" + ")" * n + " + c")
    deep_parens = deepest(lambda n: "(" * n + "z" + ")" * n + "^2 + c")
    wide = parse(" + ".join(["z*z"] * 30))
    for node in (deep_calls, deep_parens, wide):
        assert node is not None
        code, _ = compiler.generate(node, "mandelbrot")
        assert len(code) < 20_000


@pytest.mark.parametrize(
    "src,params",
    [
        ("z^2 + 0.123456789*c + alpha", {"alpha"}),
        ("z^2 + 31415926535*c", set()),
        ("exp(z) + 2.718281828i", set()),
        ("z^2 + c + quux_9/z", {"quux_9"}),
    ],
)
def test_user_text_never_reaches_the_generated_source(src, params):
    node = parse(src, params)
    for mode in ("mandelbrot", "julia"):
        code, hoisted = compiler.generate(node, mode)
        for fragment in ("0.123456789", "31415926535", "2.718281828", "alpha", "quux_9", "i*", "/z"):
            assert fragment not in code
        assert hoisted, "constants must be hoisted into runtime slots"


def test_generator_is_closed_over_the_ast_grammar():
    """Trees that the parser can never produce are still refused by the generator."""
    z = Var("z")
    bad = [
        Call("__import__", [z]),
        Call("eval", [z]),
        Call("sin", [z, z]),
        Call("pow", [z]),
        Binary("**", z, z),
        Binary("%", z, z),
        Binary("@", z, z),
        Unary("~", z),
        Unary("not ", z),
        Binary("+", z, "os.system('x')"),  # not a node at all
        object(),
    ]
    for node in bad:
        with pytest.raises(compiler.CompileError):
            compiler.generate(node, "mandelbrot")
    with pytest.raises(compiler.CompileError):
        compiler.generate(Var("z"), "evil_mode")


def test_unknown_variables_are_never_emitted():
    # a non-pixel variable is hoisted (evaluated by the interpreter), never named in the code
    code, hoisted = compiler.generate(Binary("+", Var("z"), Var("__builtins__")), "mandelbrot")
    assert "__builtins__" not in code
    assert len(hoisted) == 1


@pytest.mark.parametrize(
    "tampered",
    [
        "import os\n",
        "def ff_kernel(gr):\n    return __import__('os')\n",
        "def ff_kernel(gr):\n    return gr.__class__\n",
        "def ff_kernel(gr):\n    return 'x'\n",
        "def ff_kernel(gr):\n    return evil(gr)\n",
        "def ff_kernel(gr):\n    return [x for x in gr]\n",
        "@njit\ndef ff_kernel(gr):\n    return gr\n",
        "def ff_kernel(gr):\n    return gr\ndef other():\n    pass\n",
        "def ff_kernel(gr):\n    return lambda: gr\n",
    ],
)
def test_audit_rejects_unexpected_code(tampered):
    with pytest.raises((compiler.CompileError, SyntaxError)):
        compiler.audit(tampered)


def test_numbers_and_names_in_generated_code_are_generator_owned():
    import ast

    code, _ = compiler.generate(
        parse("((z^2 + c - 1)/(2*z + c - 2))^2 + a*conj(z) + pow(z, z) - z^-3", {"a"}), "mandelbrot"
    )
    consts = {n.value for n in ast.walk(ast.parse(code)) if isinstance(n, ast.Constant)}
    assert consts <= {0.0, 1.0, 0.5, 1e-300} | set(range(16))


def test_unicode_whitespace_and_operators_are_normalised_safely():
    node = parse("z · z − c ")
    code, hoisted = compiler.generate(node, "julia")
    assert "h_mul(zr, zi, zr, zi)" in code and len(hoisted) == 1


def test_generator_is_total_on_random_trees():
    """Every tree of the grammar yields audited code (generate() runs the audit)."""
    rng = np.random.default_rng(7)
    leaves = [
        lambda: Var("z"),
        lambda: Var("c"),
        lambda: Var("pixel"),
        lambda: Var("a"),
        lambda: Num(complex(rng.normal(), rng.normal())),
        lambda: Num(complex(int(rng.integers(-70, 70)))),
    ]
    fns = sorted(compiler._CALLS)

    def tree(d):
        if d == 0 or rng.random() < 0.25:
            return leaves[int(rng.integers(len(leaves)))]()
        k = int(rng.integers(4))
        if k == 0:
            return Unary("-", tree(d - 1))
        if k == 1:
            return Binary(str(rng.choice(["+", "-", "*", "/", "^"])), tree(d - 1), tree(d - 1))
        if k == 2:
            return Call(fns[int(rng.integers(len(fns)))], [tree(d - 1)])
        return Call("pow", [tree(d - 1), tree(d - 1)])

    for _ in range(300):
        t = tree(6)
        for mode in ("mandelbrot", "julia"):
            code, _ = compiler.generate(t, mode)
            assert code.startswith("def ff_kernel(")


@needs_jit
def test_exec_namespace_has_no_builtins():
    assert compiler._NS["__builtins__"] == {}
    assert not {"open", "eval", "exec", "__import__", "getattr", "os", "sys"} & set(compiler._NS)


# ------------------------------------------------------------------ equivalence with the interpreter

EXACT = [  # (formula, mode, params, escape radius, c)
    ("z^2 + c", "mandelbrot", {}, 4.0, 0j),
    ("z^2 + c", "julia", {}, 4.0, -0.4 + 0.6j),
    ("z^3 + c", "mandelbrot", {}, 2.0, 0j),
    ("z^4 - 0.5i*z + c", "mandelbrot", {}, 4.0, 0j),
    ("z^2 + a*conj(z) + c", "mandelbrot", {"a": 0.25 + 0.1j}, 4.0, 0j),
    ("((z^2 + c - 1)/(2*z + c - 2))^2", "mandelbrot", {}, 100.0, 0j),
    ("z^2 + c + p/z", "mandelbrot", {"p": -0.01 + 0.0j}, 10.0, 0j),
    ("c*z*(1 - z)", "julia", {}, 8.0, 2.9 + 0.4j),
    ("z^-2 + c", "mandelbrot", {}, 4.0, 0j),
    ("z^z + c", "mandelbrot", {}, 4.0, 0j),
    ("recip(z^2) + pixel*0.1 + c", "julia", {}, 4.0, 0.3 + 0.2j),
    ("exp(z) + c", "mandelbrot", {}, 50.0, 0j),
    ("sqrt(z) + z^2 + c", "mandelbrot", {}, 4.0, 0j),
    ("abs(z)^2 + re(z) - im(z)*i + arg(z) + c", "mandelbrot", {}, 4.0, 0j),
    ("z^(k) + c", "mandelbrot", {"k": 3 + 0j}, 4.0, 0j),
    ("(abs(re(z)) + abs(im(z))*i)^2 + c", "mandelbrot", {}, 4.0, 0j),
]


@needs_jit
@pytest.mark.parametrize("src,mode,params,radius,c", EXACT)
def test_kernel_reproduces_interpreter_exactly(src, mode, params, radius, c):
    g = Viewport(-0.3, 0.05, 3.3, 96, 72).complex_grid()
    for smooth in (False, True):
        mu0, in0, i0 = formula_field(src, g, mode, 150, radius, c_param=c, params=params, smooth=smooth)
        mu1, in1, i1 = formula_field(src, g, mode, 150, radius, c_param=c, params=params, smooth=smooth, engine="numba")
        assert i0["engine"] == "numpy" and i1["engine"] == "numba"
        assert np.array_equal(in0, in1)
        if not smooth:
            assert np.array_equal(mu0[~in0], mu1[~in1])  # identical escape counts
        assert np.allclose(mu0[~in0], mu1[~in1], rtol=0, atol=1e-9)
        assert i1["smooth_degree"] == i0["smooth_degree"]


@needs_jit
@pytest.mark.parametrize(
    "src,mode,radius,c",
    [
        ("sin(z)*c", "mandelbrot", 50.0, 0j),
        ("c*sin(z)", "julia", 50.0, 1 + 0.1j),
        ("cosh(z) + c", "mandelbrot", 50.0, 0j),
        ("log(z) + c", "mandelbrot", 4.0, 0j),
        ("tan(z) + tanh(z) + cos(z) + sinh(z) + c", "mandelbrot", 50.0, 0j),
        ("pow(z, 2.5) + c", "mandelbrot", 4.0, 0j),
    ],
)
def test_transcendental_kernels_agree_to_rounding(src, mode, radius, c):
    """cmath in Numba and NumPy's complex sin/log/… differ by a few ulp; chaotic orbits
    may therefore escape one iteration apart on a handful of boundary pixels."""
    g = Viewport(0.0, 0.0, 4.0, 96, 72).complex_grid()
    mu0, in0, _ = formula_field(src, g, mode, 120, radius, c_param=c, smooth=False)
    mu1, in1, _ = formula_field(src, g, mode, 120, radius, c_param=c, smooth=False, engine="numba")
    same = (in0 == in1) & ((in0 & in1) | (mu0 == mu1))
    assert same.mean() >= 0.98


@needs_jit
def test_kernel_handles_overflow_and_division_by_zero():
    g = Viewport(0, 0, 6.0, 64, 48).complex_grid()
    for src in ("exp(z) + c", "1/z + c", "z/(z - z) + c", "log(z - z) + c", "z^-1 + c"):
        mu, inside, info = formula_field(src, g, "mandelbrot", 60, 50.0, engine="numba")
        mu0, inside0, _ = formula_field(src, g, "mandelbrot", 60, 50.0)
        assert info["engine"] == "numba"
        assert np.isfinite(mu[~inside]).all() and np.isfinite(mu0[~inside0]).all()
        assert np.array_equal(inside, inside0)


# ------------------------------------------------------------------ cache, fallback, integration


@needs_jit
def test_kernel_cache_is_keyed_by_tree_shape(monkeypatch):
    g = Viewport(0, 0, 3, 16, 12).complex_grid()
    formula_field("z^2 + 0.25*conj(z) + c", g, "mandelbrot", 20, 4.0, engine="numba")
    misses = compiler.STATS["misses"]
    _, _, info = formula_field("z^2 + 0.6*conj(z) + c", g, "mandelbrot", 20, 4.0, engine="numba")
    assert compiler.STATS["misses"] == misses  # same shape, other constant: no recompilation
    assert "compile_ms" not in info
    formula_field("z^2 + 0.25*conj(z) + c", g, "julia", 20, 4.0, engine="numba")
    assert compiler.STATS["misses"] == misses + 1  # other mode: other kernel


@needs_jit
def test_cache_is_bounded(monkeypatch):
    monkeypatch.setattr(compiler, "CACHE_SIZE", 2)
    compiler.clear_cache()
    g = Viewport(0, 0, 3, 8, 8).complex_grid()
    for src in ("z^2 + c", "z^3 + c", "z^5 + c"):
        formula_field(src, g, "mandelbrot", 10, 4.0, engine="numba")
    assert len(compiler._CACHE) == 2


def test_fallback_when_numba_is_unavailable(monkeypatch):
    monkeypatch.setattr(compiler, "AVAILABLE", False)
    g = Viewport(0, 0, 3, 16, 12).complex_grid()
    _, _, info = formula_field("z^2 + c", g, "mandelbrot", 30, 4.0, engine="auto")
    assert info["engine"] == "numpy" and info["engine_reason"]
    with pytest.raises(compiler.CompileError):
        formula_field("z^2 + c", g, "mandelbrot", 30, 4.0, engine="numba")


@needs_jit
def test_fallback_when_compilation_fails(monkeypatch, caplog):
    def boom(src):
        raise RuntimeError("simulated LLVM failure")

    monkeypatch.setattr(compiler, "_compile", boom)
    compiler.clear_cache()
    g = Viewport(0, 0, 3, 16, 12).complex_grid()
    with caplog.at_level(logging.WARNING):
        mu, _, info = formula_field("z^7 + c", g, "mandelbrot", 30, 4.0, engine="auto")
    assert info["engine"] == "numpy"
    assert "simulated LLVM failure" in info["engine_reason"]
    assert any("simulated LLVM failure" in r.getMessage() for r in caplog.records)
    ref, _, _ = formula_field("z^7 + c", g, "mandelbrot", 30, 4.0)
    assert np.array_equal(mu, ref, equal_nan=True)  # the fallback is exactly the interpreter
    compiler.clear_cache()


def test_compute_field_reports_engine():
    p = FractalParams(
        fractal="formula",
        formula="z^2 + a*conj(z) + c",
        formula_params={"a": [0.25, 0.0]},
        center_x=-0.5,
        span=3.4,
        max_iter=60,
    )
    fast = compute_field(p, 64, 48)
    ref = compute_field(p, 64, 48, use_fast=False)
    assert ref.meta["engine"] == "numpy" and ref.meta["formula"]["engine"] == "numpy"
    assert fast.meta["engine"] == ("numba" if compiler.AVAILABLE else "numpy")
    assert fast.meta["formula"]["engine"] == fast.meta["engine"]
    assert np.array_equal(fast.inside, ref.inside)
    assert np.allclose(fast.value[~fast.inside], ref.value[~ref.inside], atol=1e-5)
