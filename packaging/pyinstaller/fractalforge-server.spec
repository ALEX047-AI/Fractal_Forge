# PyInstaller spec for the FractalForge server (one-directory build).
#
# One-dir instead of one-file: NumPy, SciPy and llvmlite ship hundreds of
# shared libraries; a one-file build would unpack them to a temporary folder on
# every start (slow, and blocked by some antivirus setups). The desktop
# installers place this folder inside the application directory.
#
# Build from the repository root after `npm --prefix frontend run build`:
#   pyinstaller packaging/pyinstaller/fractalforge-server.spec --noconfirm
from pathlib import Path

from PyInstaller.utils.hooks import collect_submodules

ROOT = Path(SPECPATH).resolve().parents[1]  # noqa: F821  # SPECPATH is injected by PyInstaller
DIST = ROOT / "frontend" / "dist"
if not (DIST / "index.html").exists():
    raise SystemExit("frontend/dist is missing: run `npm --prefix frontend run build` first")

# backend.api discovers routes_*.py at runtime, so list every backend module explicitly.
hidden = collect_submodules("backend") + ["scipy.stats", "scipy.optimize", "scipy.ndimage"]

a = Analysis(  # noqa: F821
    [str(ROOT / "packaging" / "pyinstaller" / "entry.py")],
    pathex=[str(ROOT)],
    datas=[(str(DIST), "frontend/dist")],
    hiddenimports=hidden,
    excludes=["tkinter", "matplotlib", "IPython", "pytest", "PyInstaller"],
    noarchive=False,
)
pyz = PYZ(a.pure)  # noqa: F821
exe = EXE(  # noqa: F821
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,
    name="fractalforge-server",
    console=True,  # the desktop shell starts it hidden and reads its stdout
    icon=str(ROOT / "packaging" / "icons" / "fractalforge.ico") if (ROOT / "packaging" / "icons" / "fractalforge.ico").exists() else None,
)
coll = COLLECT(exe, a.binaries, a.datas, name="fractalforge-server")  # noqa: F821
