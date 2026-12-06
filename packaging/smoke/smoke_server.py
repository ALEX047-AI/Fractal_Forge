"""Smoke test of a packaged (or source) FractalForge server.

    python packaging/smoke/smoke_server.py <server-command...>

Starts the server with a random session token and ``--port 0``, waits for the
ready line, then exercises the real computation paths that break most often
in frozen builds: Numba kernels, the formula JIT (code generation + njit),
SciPy optimisation (inverse search), Pillow PNG encoding and the static UI.
Exits non-zero on the first failure. Uses only the standard library so it can
run on a machine without the project's Python environment.
"""
from __future__ import annotations

import json
import os
import secrets
import subprocess
import sys
import tempfile
import time
import urllib.request

READY_TIMEOUT_S = 180


def main() -> int:
    cmd = sys.argv[1:]
    if not cmd:
        print(__doc__)
        return 2
    token = secrets.token_hex(16)
    data = tempfile.mkdtemp(prefix="ff-smoke-")
    env = dict(os.environ, FF_API_TOKEN=token, FRACTALFORGE_DATA=data)
    proc = subprocess.Popen([*cmd, "--port", "0"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env,
                            text=True, encoding="utf-8", errors="replace")
    port = None
    t0 = time.time()
    lines = []
    try:
        assert proc.stdout is not None
        while time.time() - t0 < READY_TIMEOUT_S:
            line = proc.stdout.readline()
            if not line:
                if proc.poll() is not None:
                    break
                continue
            lines.append(line.rstrip())
            if line.startswith("{") and '"ready"' in line:
                port = json.loads(line)["port"]
                break
        if port is None:
            print("server did not become ready:\n" + "\n".join(lines[-40:]))
            return 1
        print(f"ready on port {port} after {time.time() - t0:.1f} s")
        base = f"http://127.0.0.1:{port}"

        def call(path: str, body: dict | None = None, token_ok: bool = True) -> tuple[int, bytes, dict]:
            req = urllib.request.Request(base + path, data=None if body is None else json.dumps(body).encode(),
                                         headers={"Content-Type": "application/json",
                                                  **({"X-FF-Token": token} if token_ok else {})},
                                         method="GET" if body is None else "POST")
            try:
                with urllib.request.urlopen(req, timeout=300) as r:
                    return r.status, r.read(), dict(r.headers)
            except urllib.error.HTTPError as e:
                return e.code, e.read(), dict(e.headers)

        checks = []
        status, _, _ = call("/api/health", token_ok=False)
        checks.append(("API rejects requests without the session token", status == 403))
        status, body, _ = call("/api/health")
        health = json.loads(body)
        checks.append((f"health {health.get('version')} jit={health.get('jit')}", status == 200))
        status, body, _ = call("/api/render", {"fractal": "mandelbrot", "width": 320, "height": 200})
        checks.append(("Mandelbrot PNG render", status == 200 and body[:8] == b"\x89PNG\r\n\x1a\n"))
        status, body, headers = call("/api/render", {"fractal": "formula", "formula": "z^3 + c", "width": 160,
                                                     "height": 100, "center_x": 0, "span": 3})
        stats = json.loads(headers.get("X-FF-Stats") or headers.get("x-ff-stats") or "{}")
        checks.append((f"formula render (engine {stats.get('engine', '?')})", status == 200))
        status, body, _ = call("/api/inverse/mask/from-params", {"params": {"fractal": "julia", "c_re": -1, "c_im": 0,
                                                                           "span": 3.2, "center_x": 0},
                                                                "width": 64, "height": 64})
        if status != 200:
            print("mask request failed:", status, body[:500])
            return 1
        mask = json.loads(body)["mask"]
        status, body, _ = call("/api/inverse/jobs", {"target": mask, "budget": 200, "resolution": 32,
                                                    "baseline": False, "top_k": 1})
        job = json.loads(body)
        for _ in range(600):
            status, body, _ = call(f"/api/jobs/{job['id']}")
            job = json.loads(body)
            if job["status"] in ("completed", "failed", "cancelled"):
                break
            time.sleep(0.2)
        best = (job.get("result") or {}).get("candidates", [{}])[0].get("free", {})
        checks.append((f"inverse search (SciPy) -> {best}", job["status"] == "completed"))
        status, body, _ = call("/", token_ok=False)
        checks.append(("static UI served", status == 200 and b"<div id=\"root\"" in body))
        ok = True
        for name, passed in checks:
            print(("PASS " if passed else "FAIL ") + name)
            ok &= passed
        return 0 if ok else 1
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    sys.exit(main())
