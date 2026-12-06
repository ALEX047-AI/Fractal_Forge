"""The standalone server entry point: ready line, token and parent watchdog."""

from __future__ import annotations

import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _start(extra_args: list[str], env_extra: dict[str, str], tmp_path: Path) -> subprocess.Popen:
    env = dict(os.environ, FRACTALFORGE_DATA=str(tmp_path), **env_extra)
    return subprocess.Popen(
        [sys.executable, "-m", "backend.server", "--port", "0", *extra_args],
        cwd=ROOT,
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
    )


def _ready(proc: subprocess.Popen) -> dict:
    assert proc.stdout is not None
    for _ in range(200):
        line = proc.stdout.readline()
        if line.startswith("{"):
            return json.loads(line)
    raise AssertionError("no ready line")


def test_ready_line_and_token(tmp_path):
    proc = _start([], {"FF_API_TOKEN": "t0k"}, tmp_path)
    try:
        ready = _ready(proc)
        assert ready["event"] == "ready" and ready["port"] > 0
        req = urllib.request.Request(f"http://127.0.0.1:{ready['port']}/api/health", headers={"X-FF-Token": "t0k"})
        with urllib.request.urlopen(req, timeout=30) as r:
            assert json.loads(r.read())["status"] == "ok"
    finally:
        proc.terminate()
        proc.wait(timeout=30)


def test_exits_when_parent_disappears(tmp_path):
    # A short-lived stand-in for the desktop shell.
    parent = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(60)"])
    proc = _start(["--parent-pid", str(parent.pid)], {}, tmp_path)
    try:
        _ready(proc)
        parent.kill()
        parent.wait()
        t0 = time.time()
        while proc.poll() is None and time.time() - t0 < 20:
            time.sleep(0.2)
        assert proc.poll() is not None, "server kept running after its parent died"
    finally:
        if proc.poll() is None:
            proc.kill()
