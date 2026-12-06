import numpy as np

from backend.engine import escape_counts, render_png


def test_mandelbrot_origin_is_bounded():
    a = escape_counts("mandelbrot", 101, 101, 0, 0, 2, 60)
    assert a[50, 50] == 60


def test_mandelbrot_far_point_escapes():
    a = escape_counts("mandelbrot", 101, 101, 3, 0, 2, 60)
    assert a[50, 50] == 1


def test_julia_c_zero_origin_is_bounded():
    a = escape_counts("julia", 101, 101, 0, 0, 2, 60, 0, 0)
    assert a[50, 50] == 60


def test_palette_does_not_change_math():
    a = escape_counts("mandelbrot", 64, 48, -0.5, 0, 3, 30)
    assert render_png(a, 30, "ocean") != render_png(a, 30, "fire")
    assert np.array_equal(a, escape_counts("mandelbrot", 64, 48, -0.5, 0, 3, 30))
