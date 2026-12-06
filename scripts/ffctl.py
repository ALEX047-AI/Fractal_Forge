"""FractalForge launcher (Windows and Linux, standard library only).

    python scripts/ffctl.py start [--port 8000] [--no-browser] [--rebuild]
    python scripts/ffctl.py stop
    python scripts/ffctl.py status
    python scripts/ffctl.py test [--quick]

``start`` prepares everything that is missing (virtual environment, Python
dependencies, frontend production build), starts the server in the background,
waits until ``/api/health`` answers and opens the browser.  The PID is kept in
``data/server.json`` so that ``stop`` only terminates the server it started.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import signal
import subprocess
import sys
import time
import urllib.request
import venv
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENV = ROOT / ".venv"
DATA = ROOT / "data"
STATE = DATA / "server.json"
LOGS = ROOT / "logs"
WIN = os.name == "nt"
VPY = VENV / ("Scripts/python.exe" if WIN else "bin/python")


def say(msg: str) -> None:
    print(f"[FractalForge] {msg}", flush=True)


def run(cmd: list[str], **kw) -> None:
    say("$ " + " ".join(cmd))
    subprocess.run(cmd, check=True, **kw)


def ensure_venv() -> None:
    if not VPY.exists():
        if sys.version_info < (3, 11):  # noqa: UP036  # the launcher may run under an older system Python
            sys.exit("Нужен Python 3.11 или новее / Python 3.11 or newer is required")
        say("Создаю виртуальное окружение .venv …")
        venv.EnvBuilder(with_pip=True).create(VENV)
    stamp = VENV / ".requirements.stamp"
    req = ROOT / "requirements.txt"
    if not stamp.exists() or stamp.read_text() != req.read_text():
        say("Устанавливаю зависимости Python (один раз) …")
        run([str(VPY), "-m", "pip", "install", "--disable-pip-version-check", "-q", "-r", str(req)])
        stamp.write_text(req.read_text())


def npm() -> str | None:
    return shutil.which("npm.cmd" if WIN else "npm") or shutil.which("npm")


def ensure_frontend(rebuild: bool) -> None:
    dist = ROOT / "frontend" / "dist" / "index.html"
    if dist.exists() and not rebuild:
        return
    n = npm()
    if not n:
        if dist.exists():
            return
        sys.exit(
            "Нет собранного интерфейса (frontend/dist) и не найден Node.js/npm. Установите Node.js 20+ "
            "или скопируйте готовую папку frontend/dist."
        )
    fe = ROOT / "frontend"
    if not (fe / "node_modules").exists():
        say("Устанавливаю зависимости интерфейса (один раз) …")
        run([n, "ci", "--no-audit", "--no-fund"], cwd=fe)
    say("Собираю интерфейс …")
    run([n, "run", "build"], cwd=fe)


def health(port: int, timeout: float = 1.0) -> dict | None:
    try:
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=timeout) as r:
            return json.loads(r.read().decode())
    except Exception:
        return None


def alive(pid: int) -> bool:
    if WIN:
        # tasklist prints in the OEM code page: compare bytes, never decode
        cmd = ["tasklist", "/FI", f"PID eq {pid}", "/NH", "/FO", "CSV"]
        out = subprocess.run(cmd, capture_output=True, check=False).stdout or b""
        return f'"{pid}"'.encode() in out
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def read_state() -> dict | None:
    try:
        return json.loads(STATE.read_text())
    except (OSError, ValueError):
        return None


def start(port: int, browser: bool, rebuild: bool) -> None:
    st = read_state()
    if st and alive(st["pid"]) and health(st["port"]):
        say(f"Уже запущено: http://localhost:{st['port']}")
        if browser:
            webbrowser.open(f"http://localhost:{st['port']}")
        return
    if health(port):
        sys.exit(f"Порт {port} уже занят другим сервером. Укажите другой: --port 8001")
    ensure_venv()
    ensure_frontend(rebuild)
    DATA.mkdir(exist_ok=True)
    LOGS.mkdir(exist_ok=True)
    log = (LOGS / "server.log").open("ab")  # handed to the detached server process
    cmd = [str(VPY), "-m", "uvicorn", "backend.main:app", "--host", "127.0.0.1", "--port", str(port)]
    kw: dict = {"cwd": ROOT, "stdout": log, "stderr": subprocess.STDOUT, "stdin": subprocess.DEVNULL}
    if WIN:
        kw["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS
    else:
        kw["start_new_session"] = True
    proc = subprocess.Popen(cmd, **kw)
    STATE.write_text(json.dumps({"pid": proc.pid, "port": port, "started": time.time()}))
    say("Запускаю сервер …")
    for _ in range(240):
        if proc.poll() is not None:
            sys.exit(f"Сервер завершился с кодом {proc.returncode}; подробности в logs/server.log")
        h = health(port)
        if h:
            say(f"Готово: FractalForge {h.get('version', '')} работает на http://localhost:{port}")
            say("Первые вычисления могут занять 20–30 с: компилируются ядра Numba.")
            if browser:
                webbrowser.open(f"http://localhost:{port}")
            return
        time.sleep(0.5)
    sys.exit("Сервер не ответил за 120 с; см. logs/server.log")


def stop() -> None:
    st = read_state()
    if not st:
        say("Сервер, запущенный этим скриптом, не найден.")
        return
    pid = st["pid"]
    if alive(pid):
        if WIN:
            subprocess.run(["taskkill", "/PID", str(pid), "/T", "/F"], capture_output=True, check=False)
        else:
            try:
                os.killpg(pid, signal.SIGTERM)
            except OSError:
                os.kill(pid, signal.SIGTERM)
        for _ in range(40):
            if not alive(pid):
                break
            time.sleep(0.25)
    STATE.unlink(missing_ok=True)
    say("Сервер остановлен." if not alive(pid) else f"Не удалось остановить процесс {pid}")


def status() -> None:
    st = read_state()
    if st and alive(st["pid"]) and health(st["port"]):
        say(f"Работает: http://localhost:{st['port']} (PID {st['pid']})")
    else:
        say("Не запущен.")


def test(quick: bool) -> None:
    ensure_venv()
    rc = subprocess.run([str(VPY), "-m", "pytest", "-q"], cwd=ROOT, check=False).returncode
    if not quick:
        env = dict(os.environ, FF_DISABLE_JIT="1")
        rc |= subprocess.run([str(VPY), "-m", "pytest", "-q"], cwd=ROOT, env=env, check=False).returncode
    n = npm()
    if n:
        fe = ROOT / "frontend"
        if not (fe / "node_modules").exists():
            run([n, "ci", "--no-audit", "--no-fund"], cwd=fe)
        rc |= subprocess.run([n, "test"], cwd=fe, check=False).returncode
        rc |= subprocess.run([n, "run", "build"], cwd=fe, check=False).returncode
    else:
        say("npm не найден — тесты интерфейса пропущены")
    say("Все проверки пройдены." if rc == 0 else "Есть ошибки — см. вывод выше.")
    sys.exit(rc)


def main() -> None:
    ap = argparse.ArgumentParser(description="FractalForge launcher")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("start")
    s.add_argument("--port", type=int, default=int(os.environ.get("FF_PORT", "8000")))
    s.add_argument("--no-browser", action="store_true")
    s.add_argument("--rebuild", action="store_true")
    sub.add_parser("stop")
    sub.add_parser("status")
    t = sub.add_parser("test")
    t.add_argument("--quick", action="store_true")
    a = ap.parse_args()
    if a.cmd == "start":
        start(a.port, not a.no_browser, a.rebuild)
    elif a.cmd == "stop":
        stop()
    elif a.cmd == "status":
        status()
    else:
        test(a.quick)


if __name__ == "__main__":
    main()
