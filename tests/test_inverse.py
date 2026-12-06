"""Inverse Fractal Design: masks, metrics, search, API."""

from __future__ import annotations

import base64
import io
import time

import numpy as np
import pytest
from PIL import Image

from backend.inverse import families
from backend.inverse.masks import (
    MaskError,
    decode_mask,
    diff_image,
    encode_mask,
    mask_from_image,
    mask_from_params,
    otsu_threshold,
)
from backend.inverse.metrics import all_metrics, boundary_distances, dice, iou, ssim
from backend.inverse.objective import Problem, moments
from backend.inverse.search import run_inverse

VIEW = {"center_x": 0.0, "center_y": 0.0, "span": 3.2, "rotation": 0.0}
BASE = {"max_iter": 200, "escape_radius": 4.0}


def julia_mask(c: complex, res: int = 128, view=None) -> np.ndarray:
    return mask_from_params({"fractal": "julia", "c_re": c.real, "c_im": c.imag, **(view or VIEW), **BASE}, res, res)


# ---------------------------------------------------------------- masks
def test_mask_roundtrip_and_validation():
    m = np.zeros((40, 40), bool)
    m[10:20, 5:30] = True
    assert np.array_equal(decode_mask(encode_mask(m)), m)
    with pytest.raises(MaskError):
        decode_mask("data:image/png;base64,@@@")
    with pytest.raises(MaskError):
        decode_mask(base64.b64encode(b"not an image").decode())
    big = Image.new("L", (600, 600))
    buf = io.BytesIO()
    big.save(buf, "PNG")
    with pytest.raises(MaskError):
        decode_mask(base64.b64encode(buf.getvalue()).decode())


def test_mask_from_params_matches_set_definition():
    m = julia_mask(complex(-1.0, 0.0), 129)
    # basilica: 0 is in the filled Julia set (critical point attracted by the 2-cycle 0 ↔ −1)
    assert m[64, 64]
    # symmetric under z → −z (180° rotation of the image)
    assert np.array_equal(m, m[::-1, ::-1])
    # the corners (|z| ≈ 2.26) escape
    assert not m[0, 0] and not m[-1, -1]


def test_mask_from_image_otsu_and_invert():
    im = Image.new("L", (100, 50), 255)
    for x in range(20, 40):
        for y in range(10, 40):
            im.putpixel((x, y), 0)
    buf = io.BytesIO()
    im.save(buf, "PNG")
    m, thr = mask_from_image(buf.getvalue(), 64, 64)
    assert 0 < thr < 1
    assert m.sum() > 0 and m.mean() < 0.3  # the dark rectangle only, letter-boxed
    mi, _ = mask_from_image(buf.getvalue(), 64, 64, invert=True)
    assert np.array_equal(mi, ~m)
    with pytest.raises(MaskError):
        mask_from_image(b"\x89PNG broken", 64, 64)
    assert otsu_threshold(np.array([0.0] * 50 + [1.0] * 50)) == pytest.approx(0.5, abs=0.01)


# ---------------------------------------------------------------- metrics
def test_metrics_known_values():
    a = np.zeros((20, 20), bool)
    a[:, :10] = True
    b = np.zeros((20, 20), bool)
    b[:, 5:15] = True
    assert iou(a, b) == pytest.approx(1 / 3)
    assert dice(a, b) == pytest.approx(0.5)
    assert iou(a, a) == 1.0 and ssim(a, a) == pytest.approx(1.0)
    mean, hd = boundary_distances(a, a)
    assert mean == 0 and hd == 0
    m = all_metrics(a, b, roi=b, protected=a)
    assert m["pixel_accuracy"] == pytest.approx(0.5)
    assert m["roi_error"] == pytest.approx(0.5) and m["protected_error"] == pytest.approx(0.5)
    empty = np.zeros_like(a)
    assert iou(empty, empty) == 1.0 and boundary_distances(a, empty) == (None, None)


def test_diff_image_colours():
    t = np.array([[1, 1, 0, 0]], bool).repeat(8, 0).repeat(2, 1)
    c = np.array([[1, 0, 1, 0]], bool).repeat(8, 0).repeat(2, 1)
    rgb = diff_image(t, c)
    assert tuple(rgb[0, 0]) == (34, 211, 238)  # both
    assert tuple(rgb[0, 2]) == (217, 70, 239)  # missing
    assert tuple(rgb[0, 4]) == (245, 158, 11)  # extra


def test_moments_of_disk():
    y, x = np.mgrid[0:101, 0:101]
    d = (x - 50) ** 2 + (y - 30) ** 2 <= 20**2
    cx, cy, r = moments(d)
    assert cx == pytest.approx(50.5, abs=0.01) and cy == pytest.approx(30.5, abs=0.01)
    assert r == pytest.approx(20 / np.sqrt(2), rel=0.03)


# ---------------------------------------------------------------- search
def test_loss_minimal_at_truth_and_empty_candidate_penalised():
    t = julia_mask(complex(-0.123, 0.745), 96)
    prob = Problem(t, VIEW, BASE)
    true = prob.evaluate("julia", {"c_re": -0.123, "c_im": 0.745}, 96)
    near = prob.evaluate("julia", {"c_re": -0.11, "c_im": 0.73}, 96)
    wrong = prob.evaluate("julia", {"c_re": 0.5, "c_im": 0.5}, 96)  # outside M: empty set
    # at the truth only the soft (blurred-target) term remains; an empty candidate is never a good match
    assert true < near < wrong and true < 0.2 and wrong > 0.9


@pytest.mark.parametrize("c", [complex(-1.0, 0.0), complex(-0.123, 0.745), complex(0.1127, 0.5713)])
def test_recovers_julia_parameter(c):
    t = julia_mask(c, 128)
    r = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 900, 42, 64, top_k=3)
    b = r["candidates"][0]
    assert abs(complex(b["free"]["c_re"], b["free"]["c_im"]) - c) < 0.005
    assert b["metrics"]["iou"] > 0.98 and r["reachable"]
    assert r["baseline"] is not None and r["candidates"][0]["loss"] <= r["baseline"]["best_loss"]
    assert r["evaluations"] <= 900


def test_search_is_reproducible():
    t = julia_mask(complex(-0.6123, 0.4017), 96)
    a = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 300, 7, 48, top_k=2, baseline=False)
    b = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 300, 7, 48, top_k=2, baseline=False)
    assert a["candidates"][0]["free"] == b["candidates"][0]["free"]
    assert a["trace"] == b["trace"]


def test_methods_and_mirror():
    c = complex(-0.123, -0.745)  # conjugate rabbit: the mirrored image must give the conjugate parameter
    t = julia_mask(c, 96)
    for method in ("differential_evolution", "random"):
        r = run_inverse(t, VIEW, BASE, ["julia"], method, 400, 3, 64, top_k=2, baseline=False)
        assert r["method"] == method and r["evaluations"] <= 400
    r = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 900, 42, 64, top_k=3, baseline=False)
    b = r["candidates"][0]["free"]
    assert abs(complex(b["c_re"], b["c_im"]) - c) < 0.005


def test_unreachable_target_is_reported():
    sq = np.zeros((96, 96), bool)
    sq[24:72, 24:72] = True
    r = run_inverse(sq, VIEW, BASE, ["julia"], "multilevel", 300, 1, 48, top_k=2, baseline=False)
    assert not r["reachable"] and any("недостижима" in n for n in r["notes"])


def test_local_edit_with_protection_and_start():
    c = complex(-1.0, 0.0)
    t = julia_mask(c, 96)
    roi = np.zeros_like(t)
    roi[30:66, 60:90] = True
    edited = t & ~roi
    prot = np.zeros_like(t)
    prot[20:76, 5:40] = True
    r = run_inverse(
        edited,
        VIEW,
        BASE,
        ["julia"],
        "multilevel",
        300,
        1,
        48,
        roi=roi,
        protected=prot,
        start={"c_re": -1.0, "c_im": 0.0},
        local_radius=0.2,
        top_k=2,
        baseline=False,
    )
    b = r["candidates"][0]
    assert abs(b["free"]["c_re"] + 1.0) <= 0.2 + 1e-9 and abs(b["free"]["c_im"]) <= 0.2 + 1e-9
    assert b["metrics"]["protected_error"] is not None and b["metrics"]["roi_error"] is not None


def test_similarity_alignment_recovers_view():
    c = complex(-0.2, 0.0)
    shifted = {"center_x": -0.35, "center_y": 0.25, "span": 4.6, "rotation": 0.0}
    t = julia_mask(c, 128, shifted)
    r = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 600, 42, 64, align="similarity", top_k=2, baseline=False)
    b = r["candidates"][0]
    assert abs(complex(b["free"]["c_re"], b["free"]["c_im"]) - c) < 0.02
    assert b["view"]["span"] == pytest.approx(4.6, rel=0.05)
    assert b["view"]["center_x"] == pytest.approx(-0.35, abs=0.1)
    assert b["metrics"]["iou"] > 0.9


def test_family_selection_and_templates():
    c = complex(0.4, 0.3)
    t = mask_from_params({"fractal": "multijulia", "power": 3, "c_re": 0.4, "c_im": 0.3, **VIEW, **BASE}, 96, 96)
    r = run_inverse(t, VIEW, BASE, ["julia", "multijulia3"], "multilevel", 1200, 42, 64, top_k=3, baseline=False)
    b = r["candidates"][0]
    assert b["family"] == "multijulia3" and abs(complex(b["free"]["c_re"], b["free"]["c_im"]) - c) < 0.01
    assert "z³" in b["formula"]
    p = families.build_params("cubic_a", BASE, {"c_re": 0.1, "c_im": 0.2, "a_re": 0.3, "a_im": -0.1})
    assert p["formula_params"] == {"a": [0.3, -0.1]} and p["formula_mode"] == "julia"


def test_cancellation():
    from backend.core.cancel import Cancelled, CancelToken

    tok = CancelToken()
    tok.cancel()
    with pytest.raises(Cancelled):
        run_inverse(julia_mask(-1, 64), VIEW, BASE, ["julia"], "multilevel", 300, 1, 32, token=tok)


def test_invalid_arguments():
    t = julia_mask(-1, 64)
    with pytest.raises(ValueError):
        run_inverse(t, VIEW, BASE, ["nope"])
    with pytest.raises(ValueError):
        run_inverse(t, VIEW, BASE, ["julia"], "magic")
    with pytest.raises(ValueError):
        run_inverse(t[:, :32], VIEW, BASE, ["julia"])


# ---------------------------------------------------------------- API
def _wait(client, jid, timeout=180):
    t0 = time.time()
    while time.time() - t0 < timeout:
        j = client.get(f"/api/jobs/{jid}").json()
        if j["status"] in ("completed", "failed", "cancelled"):
            return j
        time.sleep(0.2)
    raise AssertionError("job timeout")


def test_api_inverse_flow(client):
    cat = client.get("/api/inverse/catalog").json()
    assert any(f["id"] == "julia" for f in cat["families"]) and "multilevel" in cat["methods"]
    m = client.post(
        "/api/inverse/mask/from-params",
        json={"params": {"fractal": "julia", "c_re": -1, "c_im": 0, **VIEW, **BASE}, "width": 96, "height": 96},
    ).json()
    assert m["mask"].startswith("data:image/png;base64,") and 0 < m["coverage"] < 1
    ev = client.post(
        "/api/inverse/evaluate",
        json={"target": m["mask"], "view": VIEW, "params": {"fractal": "julia", "c_re": -1, "c_im": 0, **BASE}},
    ).json()
    assert ev["metrics"]["iou"] == 1.0
    job = client.post(
        "/api/inverse/jobs",
        json={"target": m["mask"], "view": VIEW, "base": BASE, "budget": 400, "resolution": 48, "top_k": 3},
    ).json()
    j = _wait(client, job["id"])
    assert j["status"] == "completed", j
    res = j["result"]
    best = res["candidates"][0]
    assert abs(best["free"]["c_re"] + 1) < 0.02 and best["diff"].startswith("data:image/png")
    saved = client.post(
        "/api/inverse/experiments",
        json={"name": "Тест", "target": m["mask"], "view": VIEW, "settings": {"budget": 400}, "result": res},
    ).json()
    assert any(e["id"] == saved["id"] for e in client.get("/api/inverse/experiments").json())
    doc = client.get(f"/api/inverse/experiments/{saved['id']}").json()
    assert doc["result"]["candidates"][0]["free"] == best["free"]
    csv = client.get(f"/api/inverse/experiments/{saved['id']}/csv").text
    assert csv.splitlines()[0].startswith("rank,family,formula")
    # the reopened experiment states which search version produced it
    assert doc["algorithm"] == res["algorithm"] and doc["algorithm"]["name"] == "inverse-search"
    assert doc["engine_version"] == res["engine_version"]
    assert csv.splitlines()[0].endswith("algorithm,engine_version") and "inverse-search" in csv.splitlines()[1]
    assert res["notes_i18n"] and all(set(n["text"]) == {"ru", "en"} for n in res["notes_i18n"])
    assert client.delete(f"/api/inverse/experiments/{saved['id']}").status_code == 200
    assert client.get(f"/api/inverse/experiments/{saved['id']}").status_code == 404
    assert client.get("/api/inverse/experiments/..%2Fsecret").status_code == 404


def test_api_inverse_validation(client):
    bad = client.post("/api/inverse/jobs", json={"target": "data:image/png;base64,AAAA"})
    assert bad.status_code == 422
    m = client.post(
        "/api/inverse/mask/from-params", json={"params": {"fractal": "julia"}, "width": 64, "height": 64}
    ).json()["mask"]
    assert client.post("/api/inverse/jobs", json={"target": m, "families": ["x"]}).status_code == 422
    assert client.post("/api/inverse/jobs", json={"target": m, "base": {"fractal": "mandelbrot"}}).status_code == 422
    assert client.post("/api/inverse/jobs", json={"target": m, "budget": 10**6}).status_code == 422
    assert (
        client.post(
            "/api/inverse/mask/from-params", json={"params": {"fractal": "newton"}, "width": 64, "height": 64}
        ).status_code
        == 422
    )
    files = {"file": ("x.png", b"not an image", "image/png")}
    assert client.post("/api/inverse/mask/from-image", files=files).status_code == 422


def test_api_benchmark_quick(client):
    job = client.post("/api/inverse/benchmarks/jobs", json={"quick": True}).json()
    j = _wait(client, job["id"], 600)
    assert j["status"] == "completed", j
    s = j["result"]["summary"]
    assert s["total"] == 3 and s["passed"] == 3


def test_formula_discovery_ranks_true_template_first():
    from backend.inverse.discovery import run_discovery

    t = mask_from_params({"fractal": "multijulia", "power": 3, "c_re": 0.4, "c_im": 0.3, **VIEW, **BASE}, 96, 96)
    r = run_discovery(t, VIEW, BASE, ["julia", "multijulia3", "multijulia4"], 500, 42, 64)
    assert r["ranking"][0]["family"] == "multijulia3"
    assert [x["rank"] for x in r["ranking"]] == [1, 2, 3]
    assert any("описательная" in n for n in r["notes"])


def test_api_discover_job(client):
    m = client.post(
        "/api/inverse/mask/from-params",
        json={"params": {"fractal": "julia", "c_re": -1, "c_im": 0, **VIEW, **BASE}, "width": 64, "height": 64},
    ).json()["mask"]
    job = client.post(
        "/api/inverse/discover/jobs",
        json={"target": m, "families": ["julia", "multijulia3"], "budget_per_family": 200, "resolution": 32},
    ).json()
    j = _wait(client, job["id"])
    assert j["status"] == "completed", j
    assert j["result"]["ranking"][0]["family"] == "julia"


def test_no_false_ambiguity_for_single_basin():
    t = julia_mask(complex(-1.0, 0.0), 96)
    r = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 600, 42, 48, top_k=5, baseline=False)
    assert r["ambiguity"] is None or "Зеркальная" not in r["ambiguity"]


def test_mirror_ambiguity_on_symmetric_target():
    # union of the rabbit and its mirror image is symmetric: c and c̄ fit equally well
    a = julia_mask(complex(-0.123, 0.745), 96)
    t = a | a[::-1, :]
    r = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 900, 42, 48, top_k=4, baseline=False)
    ims = sorted(round(c["free"]["c_im"], 2) for c in r["candidates"][:2])
    assert r["ambiguity"] is not None and ims[0] == -ims[1]


# ---------------------------------------------------------------- escape-time hinge (E06)
def test_escape_hinge_vanishes_only_at_the_exact_parameters():
    c = complex(-0.8, 0.156)  # outside M: the mask is the thin level set {escape time > N}
    t = julia_mask(c, 96)
    prob = Problem(t, VIEW, dict(BASE), budget=100)
    assert prob.supports_hinge("julia")
    h0, loss0 = prob.evaluate_hinge("julia", {"c_re": c.real, "c_im": c.imag}, 96)
    assert h0 == 0.0
    hs = [prob.evaluate_hinge("julia", {"c_re": c.real + d, "c_im": c.imag}, 96)[0] for d in (1e-6, 1e-4, 1e-2)]
    assert 0 < hs[0] < hs[1] < hs[2]  # continuous funnel around the truth
    assert prob.evaluations == 4  # counted like regular evaluations
    assert [h[2] for h in prob.history] == [loss0] + [h[2] for h in prob.history[1:]]  # regular loss recorded


def test_thin_set_near_boundary_of_m_is_recovered():
    """Benchmark E06: IoU ≥ 0.98 needs |Δc| ≈ 1e-8; the hinge polishing reaches it."""
    c = complex(-0.8, 0.156)
    t = julia_mask(c, 192)
    r = run_inverse(t, VIEW, BASE, ["julia"], "multilevel", 1500, 42, 96, baseline=False, top_k=2)
    b = r["candidates"][0]
    assert abs(complex(b["free"]["c_re"], b["free"]["c_im"]) - c) < 1e-6
    assert b["metrics"]["iou"] >= 0.98
    assert r["algorithm"]["name"] == "inverse-search" and r["algorithm"]["version"]


def test_notes_are_bilingual():
    sq = np.zeros((64, 64), bool)
    sq[16:48, 16:48] = True
    r = run_inverse(sq, VIEW, BASE, ["julia"], "random", 30, 1, 32, top_k=2)
    assert r["notes"] == [n["text"]["ru"] for n in r["notes_i18n"]]
    codes = [n["code"] for n in r["notes_i18n"]]
    assert "note_unreachable" in codes
    for n in r["notes_i18n"]:
        assert n["text"]["ru"] and n["text"]["en"] and n["text"]["ru"] != n["text"]["en"]
    un = next(n for n in r["notes_i18n"] if n["code"] == "note_unreachable")
    assert un["params"]["limit"] == 0.9 and "IoU" in un["text"]["en"]


def test_errors_carry_codes():
    from backend.errors import FFError

    with pytest.raises(FFError) as e:
        run_inverse(np.zeros((32, 32), bool), VIEW, BASE, ["julia"], budget=5)
    assert e.value.code == "inv_budget"
    with pytest.raises(MaskError) as e2:
        decode_mask("data:image/png;base64,@@@")
    assert e2.value.code == "inv_mask_bad_base64" and isinstance(e2.value, ValueError)
    with pytest.raises(FFError) as e3:
        families.get("nope")
    assert e3.value.code == "inv_unknown_family" and e3.value.params == {"family": "nope"}
