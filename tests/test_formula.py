"""Formula Engine: safe parsing, error reporting, evaluation correctness."""

import numpy as np
import pytest

from backend.core import FractalParams, Viewport, compute_field
from backend.core.escape import escape_field
from backend.errors import render
from backend.formula import FormulaError, analyze, formula_field, parse, to_text
from backend.formula.interpreter import compile_node
from backend.formula.parser import degree_in_z


@pytest.mark.parametrize(
    "src,canonical",
    [
        ("z^2 + c", "z^2 + c"),
        ("z**2+c", "z^2 + c"),
        ("z_{n+1} = z² + c", "z^2 + c"),
        ("2i*z + c", "2i*z + c"),
        ("-z^2", "-z^2"),
        ("(z+1)*(z-1)", "(z + 1)*(z - 1)"),
        ("sin(z)/cos(z) + c", "sin(z)/cos(z) + c"),
        ("pow(z, 3) + c", "pow(z, 3) + c"),
    ],
)
def test_parse_and_canonical(src, canonical):
    assert to_text(parse(src)) == canonical
    assert to_text(parse(to_text(parse(src)))) == canonical


def test_power_is_right_associative_and_binds_tighter_than_unary_minus():
    n = parse("2^3^2")
    assert analyze("2^3^2")["ok"]
    assert to_text(n) == "2^3^2"
    assert compile_node(n)({}) == 512  # 2^(3^2), not (2^3)^2 = 64
    assert compile_node(parse("-2^2"))({}) == -4  # -(2^2)


@pytest.mark.parametrize(
    ("src", "code", "pos"),
    [
        ("z^2 + ", "formula_unexpected_end", 5),  # position in the normalised text "z^2 +"
        ("z^2 + c)", "formula_trailing", 7),
        ("foo(z)", "formula_unknown_function", 0),
        ("z^2 + q", "formula_unknown_variable", 6),
        ("z $ 2", "formula_bad_char", 2),
        ("sin z", "formula_paren_expected", 0),
        ("pow(z)", "formula_arg_count", 0),
        ("(z + c", "formula_expected_at_end", 6),
    ],
)
def test_errors_have_codes_messages_and_positions(src, code, pos):
    with pytest.raises(FormulaError) as e:
        parse(src)
    assert e.value.code == code
    assert e.value.message  # localised text (Russian by default)
    assert e.value.position == pos


def test_formula_error_text_in_both_languages():
    with pytest.raises(FormulaError) as e:
        parse("z $ 2")
    assert render(e.value.code, "ru", e.value.params) == "Недопустимый символ «$»"
    assert render(e.value.code, "en", e.value.params) == "Invalid character “$”"


@pytest.mark.parametrize(
    "src",
    ["__import__('os').system('x')", "().__class__", "lambda: 1", "z.real", "open('x')", "eval('1')", "z; c", "[z]"],
)
def test_code_injection_is_rejected(src):
    with pytest.raises(FormulaError):
        parse(src)


def test_limits():
    with pytest.raises(FormulaError):
        parse("z+" * 200 + "c")
    with pytest.raises(FormulaError):
        parse("(" * 40 + "z" + ")" * 40)


def test_user_parameters():
    assert analyze("z^2 + a*conj(z) + c", {"a": 0.2})["ok"]
    with pytest.raises(FormulaError):
        parse("z + c", {"sin"})  # reserved name
    with pytest.raises(FormulaError):
        parse("z + c", {"9x"})
    info = analyze("z^2 + c", {"k": 1})
    assert info["unused_params"] == ["k"]


def test_degree_detection():
    assert degree_in_z(parse("z^3 + c")) == 3
    assert degree_in_z(parse("z*z*z*z + z + c")) == 4
    assert degree_in_z(parse("sin(z) + c")) is None
    assert degree_in_z(parse("c*z*(1-z)")) == 2
    linear = analyze("2*z + c")
    assert linear["warning_codes"] == ["formula_warn_linear"] and linear["warnings"][0].startswith("Формула линейна")
    assert analyze("2*z + c", lang="en")["warnings"][0].startswith("The formula is linear in z")
    assert analyze("c^2")["warning_codes"] == ["formula_warn_no_z"]


def test_formula_matches_builtin_mandelbrot():
    vp = Viewport(-0.6, 0.0, 3.0, 160, 120)
    g = vp.complex_grid()
    _, ins_f, _ = formula_field("z^2 + c", g, "mandelbrot", 150, 2.0)
    _, ins_b = escape_field("mandelbrot", g, 150, 2.0, smooth=False)
    assert (ins_f != ins_b).mean() < 0.003


def test_formula_julia_matches_builtin_julia():
    vp = Viewport(0, 0, 3.2, 120, 90)
    g = vp.complex_grid()
    mu_f, ins_f, _ = formula_field("z^2 + c", g, "julia", 200, 4.0, c_param=-0.4 + 0.6j)
    mu_b, ins_b = escape_field("julia", g, 200, 4.0, c_param=-0.4 + 0.6j)
    assert np.array_equal(ins_f, ins_b)
    both = ~ins_f
    assert np.allclose(mu_f[both], mu_b[both], atol=1e-9)


def test_formula_overflow_is_handled():
    vp = Viewport(0, 0, 6.0, 64, 64)
    mu, inside, _ = formula_field("exp(z) + c", vp.complex_grid(), "mandelbrot", 100, 50.0)
    assert np.isfinite(mu[~inside]).all()


def test_formula_through_compute_field():
    p = FractalParams(
        fractal="formula",
        formula="z^2 + a*conj(z) + c",
        formula_params={"a": [0.25, 0.0]},
        center_x=-0.5,
        span=3.4,
        max_iter=80,
    )
    f = compute_field(p, 80, 60)
    assert f.meta["formula"]["canonical"] == "z^2 + a*conj(z) + c"
    assert 0 < f.inside.mean() < 1


def test_example_library_is_valid_documented_and_non_degenerate():
    from backend.formula import EXAMPLES

    assert len(EXAMPLES) >= 15
    ids = [e["id"] for e in EXAMPLES]
    assert len(ids) == len(set(ids))
    families = {e["family"] for e in EXAMPLES}
    assert {"classic", "parametric", "rational", "newton", "exotic"} <= families
    for e in EXAMPLES:
        assert len(e["name"]) == 2 and len(e["description"]) == 2 and all(e["description"])
        params = {k: complex(*v) for k, v in e["params"].items()}
        info = analyze(e["formula"], params)
        assert info["ok"] and not info["unused_params"], e["id"]
        v = e["view"]
        g = Viewport(v["center_x"], v["center_y"], v["span"], 48, 36).complex_grid()
        c = complex(*e["c"]) if "c" in e else 0j
        mu, inside, _ = formula_field(
            e["formula"], g, e["mode"], 120, e.get("escape_radius", 4.0), c_param=c, params=params
        )
        out = mu[~inside]
        assert inside.mean() < 0.999 and out.size and np.nanstd(out) > 0.5, e["id"]
