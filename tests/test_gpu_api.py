"""Endpoints for the browser GPU renderer: palette LUT and the raw reference field."""

import json

import numpy as np

from backend.core.compute import FractalParams, compute_field
from backend.render.palettes import BY_ID, LUT_SIZE, build_lut


def test_gpu_info(client):
    j = client.get("/api/gpu/info").json()
    assert "mandelbrot" in j["families"] and "phoenix" in j["families"]
    assert j["lut_size"] == LUT_SIZE


def test_lut_matches_server_colouring_lut(client):
    for interp in ("linear", "smooth", "step"):
        j = client.get(f"/api/gpu/lut?palette=inferno&interpolation={interp}").json()
        assert j["size"] == LUT_SIZE
        got = np.frombuffer(bytes.fromhex(j["rgb"]), dtype=np.uint8).reshape(-1, 3)
        assert np.array_equal(got, build_lut(BY_ID["inferno"]["stops"], interp))


def test_lut_custom_stops_and_errors(client):
    stops = [{"pos": 0, "color": "#000000"}, {"pos": 0.5, "color": "#ff0000"}, {"pos": 1, "color": "#ffffff"}]
    j = client.post("/api/gpu/lut", json={"palette": "x", "stops": stops, "interpolation": "smooth"}).json()
    got = np.frombuffer(bytes.fromhex(j["rgb"]), dtype=np.uint8).reshape(-1, 3)
    assert np.array_equal(got, build_lut(stops, "smooth"))
    assert client.post("/api/gpu/lut", json={"palette": "no-such-palette"}).status_code == 422
    assert client.post("/api/gpu/lut", json={"stops": [{"pos": 0, "color": "red"}]}).status_code == 422


def test_reference_field_matches_compute_field(client):
    req = {"fractal": "julia", "width": 64, "height": 40, "max_iter": 120, "smooth": False}
    r = client.post("/api/gpu/field", json=req)
    assert r.status_code == 200 and r.headers["content-type"] == "application/octet-stream"
    stats = json.loads(r.headers["X-FF-Stats"])
    assert stats["width"] == 64 and stats["compute_ms"] >= 0
    got = np.frombuffer(r.content, dtype="<f4").reshape(40, 64)
    f = compute_field(FractalParams(fractal="julia", center_x=-0.6, max_iter=120, smooth=False), 64, 40)
    assert np.array_equal(np.isnan(got), f.inside)
    assert np.array_equal(got[~f.inside], f.value[~f.inside])
    assert client.post("/api/gpu/field", json={"fractal": "newton"}).status_code == 422
    assert client.post("/api/gpu/field", json={"fractal": "mandelbrot", "width": 99999}).status_code == 422
