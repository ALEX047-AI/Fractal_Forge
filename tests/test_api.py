"""HTTP API: contracts, validation, background jobs, exports, projects (integration tests)."""

import io
import json
import time
import zipfile

import numpy as np
import pytest
from PIL import Image

from backend import __version__
from backend.core import registry
from backend.research.references import reference_mask

PNG = bytes([137, 80, 78, 71, 13, 10, 26, 10])


def wait_job(client, job_id, timeout=120):
    t0 = time.time()
    while time.time() - t0 < timeout:
        j = client.get(f"/api/jobs/{job_id}").json()
        if j["status"] in ("completed", "failed", "cancelled"):
            return j
        time.sleep(0.1)
    raise AssertionError("job timeout")


def test_health_and_catalog(client):
    h = client.get("/api/health").json()
    assert h["status"] == "ok" and h["version"] == __version__
    c = client.get("/api/catalog").json()
    ids = {f["id"] for f in c["fractals"]}
    for required in (
        "mandelbrot",
        "julia",
        "burningship",
        "multibrot",
        "tricorn",
        "newton",
        "sierpinski",
        "koch",
        "fern",
        "formula",
    ):
        assert required in ids
    assert {d["id"] for d in c["three_d"]} == {"mandelbulb", "menger"}
    assert "sin" in c["formula"]["functions"] and c["formula"]["examples"]


@pytest.mark.parametrize("fam", [f["id"] for f in registry.FRACTALS])
def test_render_every_family(client, fam):
    body = {"fractal": fam, **registry.get(fam)["view"], "width": 96, "height": 72, "max_iter": 80, "points": 20000}
    r = client.post("/api/render", json=body)
    assert r.status_code == 200, r.text
    assert r.content[:8] == PNG
    stats = json.loads(r.headers["X-FF-Stats"])
    assert stats["width"] == 96 and 0 <= stats["inside_fraction"] <= 1


def test_render_formats_custom_stops_and_cache(client):
    body = {
        "fractal": "julia",
        "c_re": -0.8,
        "c_im": 0.156,
        "center_x": 0,
        "center_y": 0,
        "span": 3.2,
        "width": 80,
        "height": 60,
        "stops": [{"pos": 0, "color": "#000000"}, {"pos": 1, "color": "#ff8800"}],
        "interpolation": "smooth",
    }
    a = client.post("/api/render", json=body)
    b = client.post("/api/render", json={**body, "color_offset": 0.3})
    assert json.loads(b.headers["X-FF-Stats"])["cached"] is True  # recolouring reuses the field
    jpg = client.post("/api/render", json={**body, "format": "jpeg", "quality": 70})
    assert jpg.headers["content-type"] == "image/jpeg" and jpg.content[:3] == b"\xff\xd8\xff"
    meta = json.loads(Image.open(io.BytesIO(a.content)).text["fractalforge"])
    assert meta["params"]["c_re"] == -0.8


def test_legacy_mvp_contract(client):
    r = client.post(
        "/api/render",
        json={"model": "julia", "c_real": 0.0, "c_imag": 0.0, "width": 64, "height": 64, "palette": "ocean"},
    )
    assert r.status_code == 200 and r.content[:8] == PNG
    r = client.post("/api/research/box-counting", json={"width": 128, "height": 128, "max_iter": 60})
    assert r.status_code == 200 and "dimension_estimate" in r.json()


@pytest.mark.parametrize(
    "body",
    [
        {"width": 4, "height": 4},
        {"width": 100000, "height": 10},
        {"fractal": "unknown"},
        {"max_iter": 0},
        {"span": -1},
        {"center_x": "NaN"},
        {"palette": "nope"},
        {"stops": [{"pos": 0, "color": "#000"}]},
        {"unexpected_field": 1},
        {"lyapunov_seq": "ABC", "fractal": "lyapunov"},
        {"formula": "import os", "fractal": "formula"},
        {"width": 2560, "height": 1600, "supersample": 3},
    ],
)
def test_invalid_render_requests_are_rejected(client, body):
    r = client.post("/api/render", json={"width": 64, "height": 64, **body})
    assert r.status_code == 422, (body, r.status_code, r.text[:200])
    assert "detail" in r.json()


@pytest.mark.parametrize(
    ("body", "code"),
    [
        ({"palette": "nope"}, "palette_unknown"),
        ({"lyapunov_seq": "ABC", "fractal": "lyapunov"}, "request_invalid"),  # schema pattern
        ({"center_x_hp": "0.1"}, "hp_pair_required"),  # FFError raised inside a schema validator
        ({"formula": "z^2 + q", "fractal": "formula"}, "formula_unknown_variable"),
        ({"width": 2560, "height": 1600, "supersample": 3}, "image_too_many_pixels"),
        ({"max_iter": 20000, "width": 2560, "height": 1600}, "work_too_large"),
    ],
)
def test_engine_errors_carry_machine_codes(client, body, code):
    r = client.post("/api/render", json={"width": 64, "height": 64, **body})
    assert r.status_code == 422
    assert r.json()["code"] == code and r.json()["detail"]


def test_error_detail_follows_accept_language(client):
    body = {"width": 64, "height": 64, "palette": "nope"}
    ru = client.post("/api/render", json=body).json()
    en = client.post("/api/render", json=body, headers={"Accept-Language": "en-US,en;q=0.9"}).json()
    assert ru == {"code": "palette_unknown", "detail": "Неизвестная палитра: nope", "params": {"palette": "nope"}}
    assert en["code"] == "palette_unknown" and en["detail"] == "Unknown palette: nope"
    # formula errors keep their position; nested project errors are localised as a whole
    f = client.post("/api/render", json={"fractal": "formula", "formula": "z $ 2"}, headers={"Accept-Language": "en"})
    assert f.json() == {"code": "formula_bad_char", "detail": "Invalid character “$”", "params": {"char": "$"},
                        "position": 2}  # fmt: skip
    proj = {"schema_version": "fractalforge.project.v2", "fractal": {"max_iter": 0}}
    p = client.post("/api/projects/validate", content=json.dumps(proj), headers={"Accept-Language": "en"}).json()
    assert p["code"] == "project_bad_params"
    assert p["detail"] == "Invalid fractal parameters: The iteration count must be between 1 and 20000"
    missing = client.get("/api/jobs/doesnotexist", headers={"Accept-Language": "en"})
    assert missing.status_code == 404 and missing.json()["detail"] == "Job not found"


def test_formula_validation_endpoint(client):
    ok = client.post("/api/formula/validate", json={"formula": "z^3 + a*c", "params": {"a": [1, 0]}}).json()
    assert ok["ok"] and ok["degree"] == 3
    bad = client.post("/api/formula/validate", json={"formula": "z^2 + (c"}).json()
    assert not bad["ok"] and bad["position"] is not None and bad["error"]
    assert bad["code"] == "formula_expected_at_end"
    en = client.post("/api/formula/validate", json={"formula": "2*z + c"}, headers={"Accept-Language": "en"}).json()
    assert en["warnings"] == ["The formula is linear in z: a fractal boundary is unlikely"]


def test_orbit_endpoint(client):
    r = client.post(
        "/api/orbit", json={"fractal": "mandelbrot", "x": 0.0, "y": 0.0, "steps": 50, "escape_radius": 2}
    ).json()
    assert r["bounded"] and len(r["orbit"]) == 51
    r = client.post("/api/orbit", json={"fractal": "mandelbrot", "x": 1.0, "y": 1.0, "escape_radius": 2}).json()
    assert r["escaped_at"] == 2
    # regression: the shared power field (default 3) must not affect quadratic families
    r = client.post("/api/orbit", json={"fractal": "mandelbrot", "x": -1.75, "y": 0.0, "steps": 100}).json()
    assert r["bounded"]
    assert client.post("/api/orbit", json={"fractal": "sierpinski", "x": 0, "y": 0}).status_code == 422


def test_render3d_endpoint(client):
    r = client.post(
        "/api/render3d", json={"shape": "menger", "iterations": 3, "width": 64, "height": 48, "max_steps": 64}
    )
    assert r.status_code == 200 and r.content[:8] == PNG
    assert client.post("/api/render3d", json={"width": 1280, "height": 800, "max_steps": 600}).status_code == 422


def test_research_endpoints(client):
    m = client.post(
        "/api/research/measure",
        json={
            "fractal": "koch",
            "center_x": 0,
            "center_y": 0,
            "span": 2.6,
            "depth": 6,
            "width": 512,
            "height": 512,
            "target": "set",
        },
    ).json()
    assert abs(m["dimension"] - 1.2619) < 0.1 and m["reference"]["value"] == pytest.approx(1.2618595)
    img = Image.fromarray(np.where(reference_mask("carpet", 243), 0, 255).astype(np.uint8), "L")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    r = client.post(
        "/api/research/image",
        files={"file": ("c.png", buf.getvalue(), "image/png")},
        data={"target": "set", "invert": "false"},
    ).json()
    assert abs(r["dimension"] - 1.89) < 0.12
    bad = client.post("/api/research/image", files={"file": ("x.png", b"garbage", "image/png")})
    assert bad.status_code == 422
    v = client.get("/api/research/validation?n=256").json()
    assert len(v["rows"]) == 7
    csv = client.post("/api/research/csv", json={"rows": [{"a": 1, "b": 2.5}], "filename": "t.csv"})
    assert csv.headers["content-type"].startswith("text/csv") and "a,b" in csv.text


def test_research_job_lifecycle(client):
    j = client.post(
        "/api/research/jobs",
        json={
            "kind": "resolution",
            "params": {"fractal": "sierpinski", "span": 2.2, "center_y": 0.2, "depth": 12},
            "resolutions": [128, 256],
            "target": "set",
        },
    ).json()
    done = wait_job(client, j["id"])
    assert done["status"] == "completed" and len(done["result"]["rows"]) == 2
    j = client.post(
        "/api/research/jobs",
        json={
            "kind": "sensitivity",
            "params": {"fractal": "mandelbrot"},
            "parameter": "max_iter",
            "values": [20, 50],
            "size": 128,
        },
    ).json()
    assert wait_job(client, j["id"])["status"] == "completed"
    j = client.post(
        "/api/research/jobs",
        json={
            "kind": "compare",
            "items": [{"fractal": "carpet", "span": 2.3}, {"fractal": "cantor", "span": 2.3, "label": "C"}],
            "size": 243,
            "target": "set",
        },
    ).json()
    res = wait_job(client, j["id"])["result"]
    assert [r["label"] for r in res["rows"]] == ["carpet", "C"]


def test_discovery_job_and_cancel(client):
    j = client.post("/api/discovery/jobs", json={"budget": 12, "seed": 9, "size": 64}).json()
    done = wait_job(client, j["id"])
    assert done["status"] == "completed" and done["result"]["evaluations"] == 12
    big = client.post("/api/discovery/jobs", json={"budget": 3000, "seed": 1, "size": 256}).json()
    time.sleep(0.3)
    client.post(f"/api/jobs/{big['id']}/cancel")
    assert wait_job(client, big["id"])["status"] == "cancelled"
    assert client.get("/api/jobs/doesnotexist").status_code == 404


KF = [
    {
        "time": 0,
        "params": {"fractal": "mandelbrot", "center_x": -0.75, "center_y": 0.1, "span": 3.0, "max_iter": 80},
        "easing": "linear",
    },
    {
        "time": 1,
        "params": {"fractal": "mandelbrot", "center_x": -0.75, "center_y": 0.1, "span": 0.03, "max_iter": 80},
        "easing": "linear",
    },
]


def test_animation_state_frame_and_validation(client):
    st = client.post("/api/animation/state", json={"keyframes": KF, "time": 0.5}).json()
    assert st["params"]["span"] == pytest.approx(0.3)  # geometric interpolation of zoom
    fr = client.post("/api/animation/frame", json={"keyframes": KF, "time": 0.5, "width": 64, "height": 48})
    assert fr.content[:8] == PNG
    dup = [{**KF[0]}, {**KF[1], "time": 0}]
    assert client.post("/api/animation/state", json={"keyframes": dup, "time": 0}).status_code == 422


@pytest.mark.parametrize("fmt", ["zip", "gif", "mp4"])
def test_animation_export_jobs(client, fmt):
    if fmt == "mp4" and not client.get("/api/health").json()["ffmpeg"]:
        pytest.skip("FFmpeg not available")
    j = client.post(
        "/api/animation/jobs",
        json={"keyframes": KF, "duration": 0.5, "fps": 8, "width": 64, "height": 48, "format": fmt},
    ).json()
    done = wait_job(client, j["id"])
    assert done["status"] == "completed", done
    f = client.get(f"/api/jobs/{j['id']}/file")
    assert f.status_code == 200
    if fmt == "zip":
        names = zipfile.ZipFile(io.BytesIO(f.content)).namelist()
        assert len(names) == 4 and names[0] == "frame_00000.png"
    elif fmt == "gif":
        assert f.content[:6] in (b"GIF89a", b"GIF87a")
    else:
        assert b"ftyp" in f.content[:32]


def test_export_image_job(client):
    j = client.post(
        "/api/export/image",
        json={
            "fractal": "julia",
            "c_re": 0.285,
            "c_im": 0.01,
            "center_x": 0,
            "center_y": 0,
            "span": 3.0,
            "width": 320,
            "height": 200,
            "supersample": 2,
            "format": "png",
        },
    ).json()
    done = wait_job(client, j["id"])
    assert done["status"] == "completed" and done["file_name"].endswith("320x200.png")
    f = client.get(f"/api/jobs/{j['id']}/file")
    im = Image.open(io.BytesIO(f.content))
    assert im.size == (320, 200)
    assert json.loads(im.text["fractalforge"])["params"]["c_re"] == 0.285
    assert client.post("/api/export/image", json={"width": 9000, "height": 9000}).status_code == 422


def test_projects_api_roundtrip(client):
    proj = {
        "schema_version": "fractalforge.project.v2",
        "name": "API test",
        "fractal": {"fractal": "newton"},
        "color": {"palette": "neon"},
        "experiments": [{"id": "e1", "name": "x", "kind": "measure", "config": {}, "result": {}, "ts": 1}],
    }
    saved = client.post("/api/projects", content=json.dumps(proj)).json()
    pid = saved["id"]
    assert client.get(f"/api/projects/{pid}").json()["experiments"][0]["id"] == "e1"
    assert any(p["id"] == pid for p in client.get("/api/projects").json())
    exp = client.get(f"/api/projects/{pid}/export")
    assert "attachment" in exp.headers["content-disposition"]
    imp = client.post("/api/projects/import", files={"file": ("p.json", exp.content, "application/json")}).json()
    assert imp["id"] != pid and imp["name"] == "API test"
    bad = client.post("/api/projects/import", files={"file": ("p.json", b"{broken", "application/json")})
    assert bad.status_code == 422
    assert client.delete(f"/api/projects/{pid}").status_code == 200
    assert client.get(f"/api/projects/{pid}").status_code == 404
    assert client.get("/api/projects/..%2F..%2Fetc").status_code in (404, 422)


def test_autosave_and_library_api(client):
    assert (
        client.put(
            "/api/autosave", content=json.dumps({"schema_version": "fractalforge.project.v2", "name": "a"})
        ).status_code
        == 200
    )
    assert client.get("/api/autosave").json()["name"] == "a"
    item = client.post("/api/library/formulas", content=json.dumps({"name": "cubic", "formula": "z^3+c"})).json()
    assert any(i["id"] == item["id"] for i in client.get("/api/library/formulas").json())
    assert client.delete(f"/api/library/formulas/{item['id']}").status_code == 200
    assert client.get("/api/library/unknown").status_code == 422
    assert client.post("/api/library/palettes", content=json.dumps({"name": "p", "stops": []})).status_code == 422
