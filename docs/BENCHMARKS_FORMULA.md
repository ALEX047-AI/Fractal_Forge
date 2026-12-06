# Formula engine: NumPy interpreter vs Numba kernel compiled from the AST

Measured 2026-12-03 with `backend/formula/bench.py`
(`.venv\Scripts\python -m backend.formula.bench`, defaults: canvas 1024×768, `max_iter` 250).
All times go through `compute_field` (the production path, banded by 64 rows), single process.

## Hardware / software

| | |
|---|---|
| CPU (`Get-CimInstance Win32_Processor`) | 12th Gen Intel(R) Core(TM) i5-1235U — 10 cores / 12 logical processors, MaxClockSpeed 1300 MHz (laptop, hybrid P/E cores) |
| RAM | 31.7 GB |
| OS | Windows 11 Pro 10.0.26300 |
| Python / NumPy / Numba | 3.12.10 / 2.5.5 / 0.68.1, 12 Numba threads |
| NumPy complex multiply | `fma` (detected by `compiler._probe_numpy_cmul`; the kernel uses `llvm.fma` in the same arrangement) |

## Results

| formula | mode | NumPy, ms | JIT cold (compile+run), ms | compile, ms | JIT warm, ms | speed-up (warm) |
|---|---|---:|---:|---:|---:|---:|
| `z^2 + c` | mandelbrot | 1357 | 3427 | 3147 | 144 | 9.4× |
| `z^3 + c` | mandelbrot | 1446 | 1145 | 982 | 169 | 8.6× |
| `z^2 + c` | julia | 1085 | 1597 | 1450 | 158 | 6.9× |
| `z^2 + a*conj(z) + c` | mandelbrot | 2064 | 1861 | 1685 | 149 | 13.8× |
| `((z^2 + c - 1)/(2*z + c - 2))^2` | mandelbrot | 9841 | 2200 | 1368 | 1371 | 7.2× |
| `z^2 + c + p/z` | mandelbrot | 112 | 991 | 910 | 77 | 1.5× |
| `exp(z) + c` | mandelbrot | 8296 | 3104 | 1233 | 2102 | 3.9× |
| `c*sin(z)` | julia | 4703 | 2602 | 1229 | 1362 | 3.5× |

* *NumPy* — median of 2 runs of the reference interpreter (`use_fast=False`).
* *JIT cold* — first call after `compiler.clear_cache()`: code generation + Numba compilation + run.
  The first kernel of a process also pays for compiling the shared helpers, hence the
  larger first row (3.1 s); later shapes compile in ≈ 0.9–1.7 s.
* *JIT warm* — median of 3 runs with the kernel in the LRU cache. Changing constants or
  parameter values (`a`, `p`, `c` in Julia mode, numeric literals) does **not** recompile:
  the cache key is the hash of the generated source, which contains no user values.
* For reference, the built-in hand-written Mandelbrot kernel (`core/jit.py`) takes ≈ 190 ms on
  the same canvas, i.e. the generated `z^2 + c` kernel is on par with it.

Variance on this laptop is noticeable (turbo/thermal state, hybrid cores): repeated runs moved
individual numbers by roughly ±20 %. Speed-up is largest for polynomial formulas with many
interior pixels (the interpreter pays a full array pass per operation per iteration) and smallest
for formulas where nearly every pixel escapes in a few iterations (`z^2 + c + p/z` here) or
where the cost is dominated by `exp`/`sin` evaluations.

## Equivalence with the interpreter

`tests/test_formula_jit.py` checks, on 96×72 grids with 150 iterations, with and without smooth
colouring: identical `inside` masks, identical escape counts (non-smooth) and smooth values within
1e-9 for 16 formulas including Julia mode, parameters, rational maps, negative and variable powers,
`exp`, `sqrt`, `abs/re/im/arg` and `pixel`. On this machine they are bit-identical.
Functions implemented with Numba's `cmath` (`sin`, `cos`, `tan`, `sinh`, `cosh`, `tanh`, `log`) and
non-integer powers differ from NumPy by a few ulp; for those the test requires ≥ 98 % identical
pixels (observed: all but a handful of boundary pixels).
