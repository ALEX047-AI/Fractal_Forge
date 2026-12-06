# FractalForge

A program for exploring fractals. It renders and displays fractals, measures their properties and solves
the inverse problem: given a drawn or edited shape, it searches for the parameters of a formula that
produces that shape.

Sukharev Engineering Lab · [Русская версия](README.md)

![Fractal Studio](docs/screenshots/03_studio_julia.jpg)

## Features
- **Fractal Studio.** 16 two-dimensional families: Mandelbrot, Julia, Burning Ship, Multibrot, Multi-Julia,
  Tricorn, Phoenix, Newton, Lyapunov, Sierpinski triangle and carpet, Cantor dust, Koch, dragon curve,
  Barnsley fern and a custom formula. Zoom to cursor, undo/redo, bookmarks, full screen.
  - **Compute mode Auto / CPU / GPU.** The GPU path renders in the browser with WebGL (float32); the server
    stays the reference.
  - **Deep zoom** for Mandelbrot and Julia via perturbation theory, verified down to a view width of 10⁻²⁹⁰.
- **Inverse Fractal Design.** Take a target mask from the Studio, an image or a preset, edit it with brush
  and eraser, mark editable and protected regions, and search for parameters whose fractal reproduces the
  mask. Results show formulas, similarity metrics, a difference map and a comparison with random search.
  Unreachable or ambiguous targets are reported as such.

  ![Inverse Fractal Design](docs/screenshots/14_inverse.jpg)
- **Formula Discovery.** Ranks the template library (z² + c, z³ + c, zᵖ + c, Phoenix, Multibrot, …) by
  similarity and complexity and shows equally good alternatives.
- **Formula Lab.** Your own iteration formulas in a safe language — no `eval`; validated syntax trees are
  JIT-compiled with Numba. Error hints and 21 examples.
- **Research Lab.** Box-counting dimension with confidence intervals, reference validation, batch image
  analysis, saved and comparable studies, CSV and JSON export.
- **Discovery.** Reproducible search for structures by descriptive metrics (entropy, complexity, boundary,
  dimension) with side-by-side comparison.
- **3D Studio** (Mandelbulb, Menger sponge in WebGL), **Animation Studio** (keyframes, ZIP/GIF/MP4),
  **Palette Studio**, **Gallery**, **Learning Center**, **Settings**; Russian and English UI.
- **Projects and export.** `fractalforge.project.v2` with autosave; PNG with parameters in metadata, JPEG,
  WebP up to 8192×8192.

## Installation
Download a build from [Releases](https://github.com/ALEX047-AI/Fractal_Forge/releases). Python, Node.js
and Rust are not required, and the app works offline once installed.

| System | File |
|---|---|
| Windows 10/11 x64 | `FractalForge-<version>-windows-x64-setup.exe`, `.msi` or `-portable.zip` |
| Ubuntu, Debian, Linux Mint, Kali | `fractalforge_<version>_amd64.deb` |
| Arch Linux, Manjaro | `fractalforge-<version>-1-x86_64.pkg.tar.zst` or `PKGBUILD` |
| Fedora | `fractalforge-<version>-1.x86_64.rpm` |
| Any x86-64 Linux | `FractalForge-<version>-linux-x86_64.AppImage` |

Details: [docs/INSTALLATION.md](docs/INSTALLATION.md) (Russian); which systems were actually tested:
[docs/SUPPORTED_PLATFORMS.md](docs/SUPPORTED_PLATFORMS.md). The installers are not code-signed, so Windows
SmartScreen warns on first launch.

## Running from source (web edition)
Python 3.11–3.13 is required; Node.js 20+ only if the UI has not been built yet.
- Windows: `START_FRACTALFORGE.cmd` (stop: `STOP_FRACTALFORGE.cmd`, tests: `RUN_TESTS.cmd`).
- Linux: `./start.sh`, `./stop.sh`, `./test.sh`.

The app opens at http://localhost:8000. Building the desktop app and installers:
[docs/BUILD_GUIDE.md](docs/BUILD_GUIDE.md). The first computations after start take 20–30 s while Numba
compiles its kernels.

## Scientific validation
- Julia parameter recovery: **15 of 15** reference experiments with success criteria fixed in advance. With
  the same budget, differential evolution passes 4 and random search 1.
- Formula Discovery: the true template ranks first or among the equivalent ones in 6 of 6 tests.
- Box-counting audit: effect of resolution, scale range, binarisation, noise and JPEG compression.

See [docs/SCIENTIFIC_VALIDATION.md](docs/SCIENTIFIC_VALIDATION.md) and [docs/BENCHMARKS.md](docs/BENCHMARKS.md).

## Limitations
- The inverse search only fits parameters within the library's families; it cannot recover an arbitrary
  formula from an arbitrary picture. Similarity percentages describe overlap, they are not the probability
  that a formula is "true".
- For multi-parameter families (Phoenix) the similarity peak is very narrow and recovery is poor.
- Box-counting estimates on a finite raster are biased low (Sierpinski at 1024 px: 1.529 vs 1.585).
- The GPU path uses float32; near the set boundary at high iteration counts it differs from the server, so
  exports and research always use the server.
- Deep zoom covers Mandelbrot and Julia only; below 10⁻²⁰⁰ a frame takes about 10 s.
- Windows 10 has not been tested; Linux was tested by installing and launching in distribution containers.

## Documentation
User: [installation](docs/INSTALLATION.md), [guide](docs/USER_GUIDE.md), [troubleshooting](docs/TROUBLESHOOTING.md),
[platforms](docs/SUPPORTED_PLATFORMS.md). Developer: [architecture](ARCHITECTURE.md),
[developer guide](docs/DEVELOPER_GUIDE.md), [build](docs/BUILD_GUIDE.md), [testing](docs/TESTING.md),
[coding standard](docs/CODING_STANDARD.md), [Git workflow](docs/GIT_WORKFLOW.md),
[contributing](CONTRIBUTING.md), [security](SECURITY.md). The detailed documentation is in Russian.

## Authorship
Sukharev Engineering Lab. Technical lead: Alexander Sukharev. A substantial part of the code was written
with AI-assisted development tools under his direction and review (see [DEVELOPMENT_HISTORY.md](DEVELOPMENT_HISTORY.md)).
The visual design is based on an approved Base44 concept.

No licence has been chosen yet; until the owner chooses one, all rights are reserved.
