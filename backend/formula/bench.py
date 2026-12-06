"""Benchmark: NumPy formula interpreter vs the Numba kernel compiled from the AST.

Run from the repository root::

    .venv\\Scripts\\python -m backend.formula.bench [width height max_iter]

Measures, through ``compute_field`` (the production path, banded):
cold = first call including kernel compilation, warm = median of 3 calls with a
cached kernel, numpy = median of 2 interpreter calls.  Prints a Markdown table.
"""

from __future__ import annotations

import platform
import statistics
import sys
import time
from collections.abc import Callable
from functools import partial

import numpy as np

from ..core import FractalParams, compute_field
from . import compiler

CASES = [
    ("z^2 + c", "mandelbrot", {}, 4.0, (-0.6, 0.0, 3.4), (0.0, 0.0)),
    ("z^3 + c", "mandelbrot", {}, 4.0, (0.0, 0.0, 3.0), (0.0, 0.0)),
    ("z^2 + c", "julia", {}, 4.0, (0.0, 0.0, 3.4), (-0.7, 0.27015)),
    ("z^2 + a*conj(z) + c", "mandelbrot", {"a": [0.25, 0.0]}, 4.0, (-0.5, 0.0, 3.6), (0.0, 0.0)),
    ("((z^2 + c - 1)/(2*z + c - 2))^2", "mandelbrot", {}, 100.0, (1.3, 0.0, 6.0), (0.0, 0.0)),
    ("z^2 + c + p/z", "mandelbrot", {"p": [-0.01, 0.0]}, 10.0, (-0.5, 0.0, 3.6), (0.0, 0.0)),
    ("exp(z) + c", "mandelbrot", {}, 50.0, (0.0, 0.0, 4.0), (0.0, 0.0)),
    ("c*sin(z)", "julia", {}, 50.0, (0.0, 0.0, 6.4), (1.0, 0.1)),
]


def _time(fn: Callable[[], object], repeat: int) -> float:
    out = []
    for _ in range(repeat):
        t0 = time.perf_counter()
        fn()
        out.append(time.perf_counter() - t0)
    return statistics.median(out) * 1000


def main(width: int = 1024, height: int = 768, max_iter: int = 250) -> None:
    """Print the benchmark table for a ``width`` × ``height`` canvas."""
    print(
        f"python {platform.python_version()}, numpy {np.__version__}, formula JIT: {compiler.REASON}, "
        f"cmul={compiler.CMUL}"
    )
    if compiler.AVAILABLE:
        import numba  # noqa: PLC0415 - optional dependency (JIT available)

        print(f"numba threads: {numba.get_num_threads()}")
    print(f"canvas {width}x{height}, max_iter {max_iter}\n")
    print("| formula | mode | NumPy, ms | JIT cold (compile+run), ms | compile, ms | JIT warm, ms | speed-up (warm) |")
    print("|---|---|---:|---:|---:|---:|---:|")
    for src, mode, params, radius, (cx, cy, span), (cre, cim) in CASES:
        p = FractalParams(
            fractal="formula",
            formula=src,
            formula_mode=mode,
            formula_params=params,
            escape_radius=radius,
            center_x=cx,
            center_y=cy,
            span=span,
            c_re=cre,
            c_im=cim,
            max_iter=max_iter,
        )
        t_np = _time(partial(compute_field, p, width, height, use_fast=False), 2)
        if not compiler.AVAILABLE:
            print(f"| `{src}` | {mode} | {t_np:.0f} | — | — | — | — |")
            continue
        compiler.clear_cache()
        t0 = time.perf_counter()
        f = compute_field(p, width, height)
        cold = (time.perf_counter() - t0) * 1000
        comp = f.meta["formula"].get("compile_ms", float("nan"))
        warm = _time(partial(compute_field, p, width, height), 3)
        print(f"| `{src}` | {mode} | {t_np:.0f} | {cold:.0f} | {comp:.0f} | {warm:.0f} | {t_np / warm:.1f}x |")
        sys.stdout.flush()


if __name__ == "__main__":
    main(*(int(a) for a in sys.argv[1:4]))
