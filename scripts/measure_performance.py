"""End-to-end performance measurements of a running FractalForge server.

    python scripts/measure_performance.py --port 8030 --out docs/data/performance.json

Starts nothing: measure a server started with ``scripts/ffctl.py start``.
Measures cold start (time until /api/health answers, passed in via --startup),
render latency, research, inverse search, export and server memory (RSS).
"""

from __future__ import annotations

import argparse
import json
import os
import platform
import statistics
import subprocess
import time
import urllib.request
from pathlib import Path


def post(port: int, path: str, body: dict, raw: bool = False):
    req = urllib.request.Request(
        f"http://127.0.0.1:{port}{path}",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=600) as r:
        data = r.read()
    return data if raw else json.loads(data)


def get(port: int, path: str):
    with urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=600) as r:
        return json.loads(r.read())


def wait_job(port: int, jid: str) -> dict:
    while True:
        j = get(port, f"/api/jobs/{jid}")
        if j["status"] in ("completed", "failed", "cancelled"):
            return j
        time.sleep(0.1)


def timed(fn, n: int = 3) -> dict:
    ts = []
    for _ in range(n):
        t0 = time.perf_counter()
        fn()
        ts.append((time.perf_counter() - t0) * 1000)
    return {"median_ms": round(statistics.median(ts), 1), "min_ms": round(min(ts), 1), "runs": n}


def rss_mb(pid: int) -> float | None:
    if os.name == "nt":
        # the venv python.exe is a launcher: measure its child (the real interpreter) when there is one
        q = f"(Get-CimInstance Win32_Process -Filter 'ParentProcessId={pid}' | Select-Object -First 1).ProcessId"
        child = subprocess.run(
            ["powershell", "-NoProfile", "-Command", q], capture_output=True, check=False
        ).stdout.strip()
        if child.isdigit():
            pid = int(child)
        out = subprocess.run(
            ["tasklist", "/FI", f"PID eq {pid}", "/FO", "CSV", "/NH"], capture_output=True, check=False
        ).stdout
        try:
            field = out.split(b'","')[4]
            digits = bytes(ch for ch in field if 48 <= ch <= 57)
            return round(int(digits) / 1024, 1)
        except Exception:
            return None
    try:
        for line in Path(f"/proc/{pid}/status").read_text().splitlines():
            if line.startswith("VmRSS"):
                return round(int(line.split()[1]) / 1024, 1)
    except OSError:
        return None
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8030)
    ap.add_argument("--pid", type=int, default=0)
    ap.add_argument("--startup", type=float, default=None, help="measured cold start, seconds")
    ap.add_argument("--out", default="docs/data/performance.json")
    a = ap.parse_args()
    p = a.port
    res: dict = {
        "machine": platform.processor(),
        "python": platform.python_version(),
        "os": platform.platform(),
        "cold_start_s": a.startup,
        "rss_mb_idle": rss_mb(a.pid) if a.pid else None,
    }
    first = time.perf_counter()
    post(p, "/api/render", {"fractal": "mandelbrot", "width": 1280, "height": 800}, raw=True)
    res["first_render_after_start_ms"] = round((time.perf_counter() - first) * 1000, 1)
    k = [0]

    def render(fr: dict, w=1280, h=800, it=250):
        def f():
            k[0] += 1  # vary the view slightly so the field cache is not hit
            post(
                p,
                "/api/render",
                {**fr, "max_iter": it, "center_x": fr.get("center_x", -0.6) + k[0] * 1e-9, "width": w, "height": h},
                raw=True,
            )

        return f

    res["render_1280x800"] = {
        "mandelbrot_250": timed(render({"fractal": "mandelbrot"})),
        "mandelbrot_1000": timed(render({"fractal": "mandelbrot"}, it=1000)),
        "julia_500": timed(render({"fractal": "julia", "center_x": 0.0, "span": 3.2}, it=500)),
        "burningship_250": timed(render({"fractal": "burningship", "center_x": -0.45, "center_y": -0.5, "span": 3.6})),
        "formula_cubic_250": timed(render({"fractal": "formula", "formula": "z^3 + c", "span": 3.2, "center_x": 0.0})),
        "sierpinski": timed(
            render({"fractal": "sierpinski", "depth": 9, "center_x": 0.5, "center_y": 0.43, "span": 1.2})
        ),
    }
    res["research_boxcount_sierpinski_1024"] = timed(
        lambda: post(
            p,
            "/api/research/measure",
            {
                "fractal": "sierpinski",
                "depth": 10,
                "center_x": 0.5,
                "center_y": 0.43,
                "span": 1.1,
                "width": 1024,
                "height": 1024,
                "target": "set",
            },
        ),
        2,
    )
    mask = post(
        p,
        "/api/inverse/mask/from-params",
        {
            "params": {
                "fractal": "julia",
                "c_re": -0.123,
                "c_im": 0.745,
                "center_x": 0,
                "center_y": 0,
                "span": 3.2,
                "max_iter": 200,
            },
            "width": 192,
            "height": 192,
        },
    )["mask"]

    def inverse():
        j = post(p, "/api/inverse/jobs", {"target": mask, "budget": 1500, "resolution": 96, "baseline": False})
        r = wait_job(p, j["id"])
        assert r["status"] == "completed", r

    res["inverse_julia_1500_evals"] = timed(inverse, 2)

    def export():
        j = post(p, "/api/export/image", {"fractal": "mandelbrot", "width": 4096, "height": 4096, "format": "png"})
        r = wait_job(p, j["id"])
        assert r["status"] == "completed", r

    res["export_png_4096"] = timed(export, 1)
    res["rss_mb_after"] = rss_mb(a.pid) if a.pid else None
    Path(a.out).parent.mkdir(parents=True, exist_ok=True)
    Path(a.out).write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
