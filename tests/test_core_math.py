"""Mathematical core: known points, symmetries, engine agreement, geometry."""

import math
import time

import numpy as np
import pytest

from backend.core import Cancelled, CancelToken, FractalParams, Viewport, compute_field, jit, registry
from backend.core.escape import escape_field, iterate, make_step, mandelbrot_known_interior
from backend.core.geometric import (
    cantor_dust_mask,
    carpet_mask,
    dragon_points,
    ifs_histogram,
    koch_points,
    sierpinski_mask,
)
from backend.core.lyapunov import lyapunov_field
from backend.core.mandelbulb import Camera, mandelbulb_de, menger_de, render_3d
from backend.core.newton import newton_field, roots_of_unity
from backend.errors import FFError, render


def point_mandelbrot(c: complex, max_iter=500, radius=2.0):
    mu, inside = escape_field("mandelbrot", np.array([c]), max_iter, radius, smooth=False)
    return bool(inside[0]), mu[0]


@pytest.mark.parametrize("c", [0j, -1 + 0j, -2 + 0j, 1j, -0.122561 + 0.744862j, 0.25 + 0j, -0.75 + 0j])
def test_mandelbrot_known_bounded_points(c):
    inside, _ = point_mandelbrot(c)
    assert inside, c


@pytest.mark.parametrize("c,expected", [(2 + 0j, 2), (3 + 0j, 1), (1 + 1j, 2), (-2.1 + 0j, 1)])
def test_mandelbrot_known_escape_iterations(c, expected):
    inside, mu = point_mandelbrot(c)
    assert not inside
    assert mu == expected


def test_mandelbrot_slow_escape_near_cusp():
    inside, mu = point_mandelbrot(0.26 + 0j, max_iter=1000)
    assert not inside and mu > 20  # passes through the "parabolic" channel slowly


def test_cardioid_shortcut_agrees_with_iteration():
    vp = Viewport(-0.4, 0.0, 2.6, 160, 120)
    g = vp.complex_grid()
    known = mandelbrot_known_interior(g)
    step, deg, _ = make_step("mandelbrot")
    _, inside = iterate(np.zeros_like(g[known]), g[known], step, 2000, 2.0, degree=deg, smooth=False)
    assert known.sum() > 1000
    assert inside.all()


def test_mandelbrot_symmetric_about_real_axis():
    p = FractalParams(fractal="mandelbrot", center_x=-0.6, center_y=0.0, span=3.0, max_iter=200)
    f = compute_field(p, 200, 150)
    assert np.array_equal(f.inside, f.inside[::-1, :])


def test_tricorn_conjugation_symmetry():
    p = FractalParams(fractal="tricorn", center_x=-0.3, center_y=0.0, span=3.6, max_iter=150)
    f = compute_field(p, 200, 150)
    mismatch = (f.inside != f.inside[::-1, :]).mean()
    assert mismatch < 0.002


def test_julia_c0_is_unit_disc():
    vp = Viewport(0, 0, 3.0, 201, 201)
    g = vp.complex_grid()
    _, inside = escape_field("julia", g, 200, 2.0, c_param=0j, smooth=False)
    r = np.abs(g)
    assert inside[r < 0.97].all()
    assert not inside[r > 1.03].any()


def test_multibrot_power2_equals_mandelbrot():
    vp = Viewport(-0.6, 0.0, 3.0, 160, 120)
    g = vp.complex_grid()
    _, a = escape_field("multibrot", g, 150, 4.0, power=2.0, smooth=False)
    _, b = escape_field("mandelbrot", g, 150, 4.0, power=2.0, smooth=False)
    assert (a != b).mean() < 0.002


def test_smooth_values_continuous_and_positive():
    p = FractalParams(fractal="mandelbrot", center_x=-0.6, center_y=0.0, span=3.4, max_iter=300)
    f = compute_field(p, 160, 120)
    v = f.value[~f.inside]
    assert np.isfinite(v).all() and (v >= 0).all()
    row = f.value[10, :40]  # exterior far from the real-axis needle: smooth gradient, no jumps > 1.5 iterations
    assert np.nanmax(np.abs(np.diff(row))) < 1.5


@pytest.mark.skipif(not jit.AVAILABLE, reason="numba not installed")
@pytest.mark.parametrize(
    "fam", ["mandelbrot", "julia", "multibrot", "multijulia", "tricorn", "phoenix", "burningship", "newton", "lyapunov"]
)
def test_jit_agrees_with_numpy_reference(fam):
    spec = registry.get(fam)
    p = FractalParams(fractal=fam, **spec["view"], max_iter=120)
    a = compute_field(p, 160, 120, use_fast=True)
    b = compute_field(p, 160, 120, use_fast=False)
    assert a.meta["engine"] == "numba" and b.meta["engine"] == "numpy"
    # chaotic orbits near the boundary may diverge in the last bits (FMA/SIMD rounding)
    assert (a.inside != b.inside).mean() < 0.01
    both = ~a.inside & ~b.inside & np.isfinite(a.value) & np.isfinite(b.value)
    assert np.median(np.abs(a.value[both] - b.value[both])) < 1e-6


@pytest.mark.skipif(not jit.AVAILABLE, reason="numba not installed")
@pytest.mark.parametrize(("fam", "power"), [("multibrot", 2.5), ("multibrot", 5.0), ("multijulia", 3.5)])
def test_jit_agrees_with_numpy_for_free_degree(fam, power):
    """Covers both power branches of the kernel (integer unrolling and the polar form)."""
    p = FractalParams(fractal=fam, center_x=0.0, center_y=0.0, span=3.0, power=power, max_iter=80, smooth=False)
    a = compute_field(p, 96, 72, use_fast=True)
    b = compute_field(p, 96, 72, use_fast=False)
    assert (a.inside != b.inside).mean() < 0.01
    same = ~a.inside & ~b.inside
    assert (a.value[same] == b.value[same]).mean() > 0.99  # integer escape steps


@pytest.mark.parametrize("fast", [True, False])
def test_huge_escape_radius_and_degree_keep_smooth_values_finite(fast):
    """|z|^16 with R = 1e6 reaches ~1e96 and z^16 of that overflows to inf: escaped values must stay finite."""
    p = FractalParams(fractal="multibrot", center_x=0.0, center_y=0.0, span=3.0, power=16.0, escape_radius=1e6)
    f = compute_field(p, 64, 48, use_fast=fast)
    v = f.value[~f.inside]
    assert v.size and np.isfinite(v).all() and (v >= 0).all()


def test_newton_roots_and_basins():
    roots = roots_of_unity(3)
    assert np.allclose(roots**3, 1)
    g = np.array([1.2 + 0.05j, -0.6 + 0.9j, -0.6 - 0.9j])
    it, root, nc = newton_field(g, 3, 60)
    assert not nc.any()
    assert list(root) == [0, 1, 2]
    assert np.all(it > 0)


def test_newton_invalid_degree():
    with pytest.raises(ValueError):
        newton_field(np.array([1j]), 1)


def test_lyapunov_known_values():
    a = np.array([2.5, 3.2, 3.9])
    lam = lyapunov_field(a, a, "A", iterations=3000, warmup=500)
    assert lam[0] == pytest.approx(math.log(0.5), abs=1e-3)  # fixed point x*=0.6: |r(1-2x*)| = 0.5
    assert lam[1] < 0  # stable period-2 cycle
    assert lam[2] > 0.3  # chaotic regime
    with pytest.raises(ValueError):
        lyapunov_field(a, a, "ABC")


def test_viewport_roundtrip_and_orientation():
    vp = Viewport(-0.5, 0.25, 3.0, 400, 300, rotation=17)
    for px, py in [(0, 0), (123.4, 77.7), (399, 299)]:
        x, y = vp.to_complex(px, py)
        qx, qy = vp.to_pixel(x, y)
        assert qx == pytest.approx(px) and qy == pytest.approx(py)
    vp0 = Viewport(0, 0, 2, 10, 10)
    x, y = vp0.grid()
    assert y[0, 0] > y[-1, 0]  # imaginary axis points up
    z = vp0.zoom_at(2, 3, 4.0)
    assert z.to_complex(2, 3) == pytest.approx(vp0.to_complex(2, 3))
    assert z.span == pytest.approx(0.5)


def test_viewport_rejects_invalid():
    with pytest.raises(ValueError):
        Viewport(0, 0, -1, 10, 10)
    with pytest.raises(ValueError):
        Viewport(float("nan"), 0, 1, 10, 10)


def test_sierpinski_area_ratio():
    vp = Viewport(0.0, 0.2, 2.2, 1024, 1024)
    full = sierpinski_mask(vp, 0).sum()
    for d in (1, 3, 5):
        ratio = sierpinski_mask(vp, d).sum() / full
        assert ratio == pytest.approx(0.75**d, rel=0.03)


def test_depth_is_limited_by_resolution():
    vp = Viewport(0.0, 0.2, 2.2, 128, 128)
    assert np.array_equal(sierpinski_mask(vp, 20), sierpinski_mask(vp, 24))


def test_carpet_and_cantor_area():
    vp = Viewport(0, 0, 2.0, 729, 729)
    assert carpet_mask(vp, 2).mean() == pytest.approx((8 / 9) ** 2, rel=0.02)
    assert cantor_dust_mask(vp, 2).mean() == pytest.approx((4 / 9) ** 2, rel=0.03)


def test_koch_polyline_geometry():
    for d in range(5):
        pts = koch_points(d)
        assert len(pts) == 3 * 4**d + 1
        assert np.allclose(pts[0], pts[-1])
        perimeter = np.hypot(*np.diff(pts, axis=0).T).sum()
        assert perimeter == pytest.approx(3 * math.sqrt(3) * (4 / 3) ** d, rel=1e-9)


def test_dragon_endpoints():
    pts = dragon_points(10)
    assert len(pts) == 2**10 + 1
    assert np.allclose(pts[0], [0, 0]) and np.allclose(pts[-1], [1, 0])


def test_fern_reproducible_and_bounded():
    vp = Viewport(0.25, 5.0, 12.0, 120, 120)
    a = ifs_histogram(vp, points=50_000, seed=3)
    b = ifs_histogram(vp, points=50_000, seed=3)
    c = ifs_histogram(vp, points=50_000, seed=4)
    assert np.array_equal(a, b)
    assert not np.array_equal(a, c)
    assert a.sum() > 0.97 * (50_000 // 4096) * 4096  # every point lands in this generous view


def test_mandelbulb_distance_estimate():
    de, _ = mandelbulb_de(np.array([[0.0, 0.0, 0.0], [3.0, 0.0, 0.0], [0.0, 0.0, 2.5]]))
    assert de[0] <= 1e-6
    assert de[1] > 1.0 and de[2] > 0.8


def test_menger_distance_estimate():
    d, _ = menger_de(np.array([[0.0, 0.0, 0.0], [0.95, 0.95, 0.95], [2.0, 0.0, 0.0]]), 3)
    assert d[0] > 0  # centre removed
    assert d[1] <= 0  # corner cube is solid
    assert d[2] == pytest.approx(1.0, abs=1e-9)


def test_render_3d_small():
    img, stats = render_3d("mandelbulb", 48, 36, cam=Camera(30, 20, 3.0), max_steps=96)
    assert img.shape == (36, 48, 3)
    assert 0.05 < stats["hit_fraction"] < 0.9


def test_render_3d_zero_light_vector_does_not_produce_nan():
    img, _ = render_3d("menger", 32, 24, iterations=2, light_dir=(0.0, 0.0, 0.0), max_steps=48)
    lit, _ = render_3d("menger", 32, 24, iterations=2, max_steps=48)
    assert np.array_equal(img, lit)  # falls back to the default light
    with pytest.raises(FFError):
        render_3d("teapot", 8, 8)


def test_cancellation_and_timeout():
    tok = CancelToken()
    tok.cancel()
    with pytest.raises(Cancelled):
        compute_field(FractalParams(fractal="mandelbrot"), 64, 64, tok)
    t2 = CancelToken(timeout_s=1e-9)
    t_end = time.monotonic()
    while time.monotonic() <= t_end:  # Windows clock ticks every ~15 ms: make sure the deadline has passed
        pass
    with pytest.raises(Cancelled):
        compute_field(
            FractalParams(fractal="lyapunov", center_x=3.4, center_y=3.4, span=1.2), 64, 64, t2, use_fast=False
        )


@pytest.mark.parametrize(
    ("bad", "code"),
    [
        ({"max_iter": 0}, "max_iter_range"),
        ({"span": 0.0}, "span_not_positive"),
        ({"escape_radius": 1.0}, "escape_radius_too_small"),
        ({"power": 50.0}, "power_range"),
        ({"fractal": "nope"}, "fractal_unknown"),
        ({"center_x": float("inf")}, "param_not_finite"),
        ({"newton_degree": 13, "fractal": "newton"}, "newton_degree_range"),
        ({"center_x_hp": "0.1"}, "hp_pair_required"),
    ],
)
def test_parameter_validation(bad, code):
    with pytest.raises(FFError) as e:
        compute_field(FractalParams(**bad), 32, 32)
    assert e.value.code == code
    assert isinstance(e.value, ValueError)  # library callers that catch ValueError keep working


@pytest.mark.parametrize(
    "name", ["center_x", "center_y", "span", "rotation", "escape_radius", "power", "c_re", "c_im", "phoenix_re",
             "phoenix_im", "relax_re", "relax_im"],
)  # fmt: skip
@pytest.mark.parametrize("value", [float("nan"), float("inf"), float("-inf")])
def test_non_finite_parameters_are_rejected(name, value):
    with pytest.raises(FFError) as e:
        compute_field(FractalParams(**{name: value}), 16, 16)
    assert e.value.code in ("param_not_finite", "span_not_positive")
    assert e.value.params.get("name", name) == name


def test_error_messages_render_in_both_languages():
    with pytest.raises(FFError) as e:
        compute_field(FractalParams(max_iter=0), 16, 16)
    assert render(e.value.code, "ru", e.value.params).startswith("Число итераций должно быть от 1 до")
    assert render(e.value.code, "en", e.value.params).startswith("The iteration count must be between 1 and")
    with pytest.raises(FFError):
        Viewport(0, 0, 1, 10, 10, rotation=float("nan"))


def test_every_family_renders():
    for spec in registry.FRACTALS:
        p = FractalParams(fractal=spec["id"], **spec["view"])
        f = compute_field(p, 96, 72)
        assert f.value.shape == (72, 96)
        assert 0.0 <= f.inside.mean() <= 1.0


@pytest.mark.parametrize("fast", [True, False])
def test_mandelbrot_family_is_quadratic_regardless_of_power_field(fast):
    """Regression: the shared ``power`` field (default 3) must not leak into Mandelbrot/Julia."""
    p = FractalParams(fractal="mandelbrot", center_x=-0.6, center_y=0.0, span=3.4, power=3.0, max_iter=200)
    f = compute_field(p, 400, 300, use_fast=fast)
    vp = p.viewport(400, 300)
    c = vp.complex_grid()[f.inside]
    assert c.real.min() < -1.7 and 0.36 < c.real.max() < 0.5  # cardioid reaches Re 0.375 at t=pi/3
    assert abs(c.imag).max() < 1.2
    j = FractalParams(fractal="julia", c_re=0.0, c_im=0.0, center_x=0, center_y=0, span=3.0, power=5.0, max_iter=100)
    g = compute_field(j, 101, 101, use_fast=fast)
    r = np.abs(j.viewport(101, 101).complex_grid())
    assert g.inside[r < 0.95].all() and not g.inside[r > 1.05].any()


def test_child_token_shares_cancel_but_not_progress():
    seen = []
    parent = CancelToken(on_progress=seen.append)
    child = parent.child()
    compute_field(FractalParams(fractal="julia", c_re=-0.4, c_im=0.6, center_x=0, center_y=0, span=3), 400, 400, child)
    assert seen == []
    parent.cancel()
    assert child.cancelled
