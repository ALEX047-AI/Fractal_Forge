"""Batch image analysis, research store (save → reopen → recompute) and upload security."""

import dataclasses
import io
import math
import time

import numpy as np
import pytest
from PIL import Image

from backend.config import LIMITS
from backend.config import data_dir as get_data_dir
from backend.research import store
from backend.research.batch import (
    BatchParams,
    ImageRejected,
    aggregate,
    analyse_image,
    binarise,
    boundary_of,
    decode_image,
    isolated_fraction,
    mask_sha256,
    pooled_curve,
    precheck_image,
    run_batch,
    safe_label,
    to_gray,
    welch_p,
)
from backend.research.references import reference_mask

MB = LIMITS.max_upload_bytes
PX = LIMITS.max_upload_pixels


def _img(mask: np.ndarray, fmt: str = "PNG", **kw) -> bytes:
    img = Image.fromarray(np.where(mask, 0, 255).astype(np.uint8), "L")  # dark structure on white
    out = io.BytesIO()
    img.save(out, format=fmt, **kw)
    return out.getvalue()


@pytest.fixture(scope="module")
def images():
    return {
        "sierpinski.png": _img(reference_mask("sierpinski", 512)),
        "carpet.png": _img(reference_mask("carpet", 486)),
        "koch.jpg": _img(reference_mask("koch", 512), "JPEG", quality=90),
    }


def _wait(client, job_id, timeout=60):
    t0 = time.time()
    while time.time() - t0 < timeout:
        j = client.get(f"/api/jobs/{job_id}").json()
        if j["status"] in ("completed", "failed", "cancelled"):
            return j
        time.sleep(0.05)
    raise AssertionError("job timeout")


def _post_batch(client, files, **form):
    data = {"threshold_mode": "otsu", "target": "set", **{k: str(v) for k, v in form.items()}}
    return client.post(
        "/api/research/batch",
        data=data,
        files=[("files", (name, raw, "application/octet-stream")) for name, raw in files],
    )


# ------------------------------------------------------------------ pure functions


def test_safe_label_strips_paths_and_control_chars():
    assert safe_label("../../etc/passwd.png", 0) == "passwd.png"
    assert safe_label("..\\..\\Windows\\win.ini", 0) == "win.ini"
    assert safe_label("C:\\x\\..\\a b.png", 1) == "a b.png"
    assert safe_label("evil\x00name\n.png", 2) == "evilname.png"
    assert safe_label("..", 3) == "image-4"
    assert safe_label(None, 4) == "image-5"
    lab = safe_label("x" * 500 + ".png", 0)
    assert len(lab) <= 80 and "/" not in lab and "\\" not in lab


def test_batch_params_validation():
    assert BatchParams().validate().threshold_mode == "otsu"
    for bad in (
        {"threshold_mode": "magic"},
        {"threshold_mode": "fixed"},
        {"threshold_mode": "fixed", "threshold": 1.5},
        {"target": "exterior"},
        {"fit_min": 64, "fit_max": 8},
        {"offsets": 0},
    ):
        with pytest.raises(ValueError):
            BatchParams(**bad).validate()
    p = BatchParams.from_dict({"threshold_mode": "fixed", "threshold": 0.4, "invert": True, "fit_min": 0})
    assert p.threshold == 0.4 and p.invert and p.fit_min is None


def test_precheck_rejects_non_images_and_bombs():
    with pytest.raises(ImageRejected):
        precheck_image(b"", MB, PX)
    with pytest.raises(ImageRejected):
        precheck_image(b"%PDF-1.4 not an image", MB, PX)
    with pytest.raises(ImageRejected):
        precheck_image(b"x" * 101, 100, PX)
    gif = io.BytesIO()
    Image.new("L", (64, 64)).save(gif, format="GIF")
    with pytest.raises(ImageRejected, match="GIF") as rej:
        precheck_image(gif.getvalue(), MB, PX)
    assert rej.value.code == "res_image_unsupported" and rej.value.status == 415
    small = _img(np.eye(8, dtype=bool))
    with pytest.raises(ImageRejected):
        precheck_image(small, MB, PX)
    # declared size above the pixel limit: rejected from the header, before decompression
    bomb = io.BytesIO()
    Image.new("1", (1200, 1200), 1).save(bomb, format="PNG")
    assert len(bomb.getvalue()) < 20_000
    with pytest.raises(ImageRejected, match="бомбы"):
        precheck_image(bomb.getvalue(), MB, 1000 * 1000)
    with pytest.raises(ImageRejected):
        decode_image(_img(reference_mask("koch", 128))[:200], MB, PX)  # truncated


def test_to_gray_composites_alpha_on_white():
    rgba = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    rgba.putpixel((3, 3), (0, 0, 0, 255))
    g = to_gray(rgba)
    assert g[3, 3] == 0.0 and g[0, 0] == 1.0
    i16 = Image.fromarray(np.full((20, 20), 65535, dtype=np.uint16))
    assert to_gray(i16).max() == pytest.approx(1.0)


def test_binarise_threshold_invert_boundary():
    g = np.ones((32, 32))
    g[8:24, 8:24] = 0.0
    m, t = binarise(g, BatchParams())
    assert 0 < t < 1 and m.sum() == 256
    mi, _ = binarise(g, BatchParams(invert=True))
    assert mi.sum() == 1024 - 256
    mb, _ = binarise(g, BatchParams(target="boundary"))
    assert mb.sum() == 60 and (mb == boundary_of(m)).all()
    mf, t2 = binarise(g, BatchParams(threshold_mode="fixed", threshold=0.3))
    assert t2 == 0.3 and (mf == m).all()


def test_isolated_fraction_and_mask_hash():
    m = np.zeros((20, 20), bool)
    m[5, 5] = True
    m[10, 10:15] = True
    assert isolated_fraction(m) == pytest.approx(1 / 6)
    assert mask_sha256(m) == mask_sha256(m.copy())
    m2 = m.copy()
    m2[0, 0] = True
    assert mask_sha256(m) != mask_sha256(m2)


def test_aggregate_and_welch():
    a = aggregate([1.5, 1.6, 1.7])
    assert a["n"] == 3 and a["mean"] == pytest.approx(1.6) and a["std"] == pytest.approx(0.1)
    assert a["mean_ci95"][0] < 1.6 < a["mean_ci95"][1]
    one = aggregate([1.2])
    assert one["std"] is None and one["mean_ci95"] is None
    assert aggregate([]) is None
    assert welch_p([1.0], [2.0, 2.1]) is None
    assert welch_p([1.0, 1.01, 0.99], [2.0, 2.01, 1.99]) < 1e-3


def test_pooled_curve_uses_common_scales():
    rows_a = [{"box_size": s, "log_count": math.log(1000 / s), "used_in_fit": True} for s in (2, 4, 8, 16)]
    rows_b = [{"box_size": s, "log_count": math.log(4000 / s), "used_in_fit": s != 16} for s in (2, 4, 8, 16, 32)]
    p = pooled_curve([rows_a, rows_b])
    assert [r["box_size"] for r in p["rows"]] == [2, 4, 8, 16]
    assert [r["used_in_fit"] for r in p["rows"]] == [True, True, True, False]
    assert p["dimension"] == pytest.approx(1.0)


def test_analyse_image_jpeg_warning_and_noise_warning():
    res, mask = analyse_image(_img(reference_mask("sierpinski", 512), "JPEG", quality=80), BatchParams(), MB, PX)
    assert any("JPEG" in w for w in res["warnings"])
    assert res["image"]["format"] == "JPEG" and mask.shape == (512, 512)
    noisy = reference_mask("koch", 512).copy()
    rng = np.random.default_rng(0)
    noisy |= rng.random(noisy.shape) < 0.01
    res2, _ = analyse_image(_img(noisy), BatchParams(), MB, PX)
    assert any("Изолированные пиксели" in w for w in res2["warnings"])
    small, _ = analyse_image(_img(reference_mask("koch", 128)), BatchParams(), MB, PX)
    assert any("Низкое разрешение" in w for w in small["warnings"])


def test_run_batch_reports_failures_per_image(images):
    blank = _img(np.zeros((64, 64), bool))
    res = run_batch([("a", images["sierpinski.png"]), ("blank", blank)], BatchParams(), MB, PX)
    assert res["rows"][0]["error"] is None and res["rows"][1]["error"]
    assert res["failed"] == 1 and res["aggregate"]["n"] == 1
    assert abs(res["rows"][0]["dimension"] - math.log(3) / math.log(2)) < 0.15


# ------------------------------------------------------------------ store: save → reopen → recompute


def test_store_save_reopen_recompute_identical(images, data_dir):
    params = BatchParams(target="set")
    staging = store.Staging()
    items = [(safe_label(k, i), v) for i, (k, v) in enumerate(images.items())]
    res = staging.finish(run_batch(items, params, MB, PX, on_mask=staging.on_mask))
    study = store.save_study(res["batch_id"], "  Тест / ../x  ", "notes")
    sid = study["id"]
    assert store.STUDY_ID_RE.match(sid)
    files = sorted(p.name for p in (data_dir / "research" / "studies" / sid).iterdir())
    assert files == [
        "mask-000.png",
        "mask-001.png",
        "mask-002.png",
        "src-000.png",
        "src-001.png",
        "src-002.jpg",
        "study.json",
    ]
    reopened = store.load_study(sid)
    assert [r["dimension"] for r in reopened["rows"]] == [r["dimension"] for r in res["rows"]]
    assert reopened["params"] == params.as_dict()
    check = store.recompute(sid, MB, PX)
    assert check["identical"] is True
    # the estimator version is stored with the study, survives reopening and is checked on recompute
    assert res["algorithm"]["name"] == "box-counting"
    assert reopened["algorithm"] == res["algorithm"] == check["algorithm"]
    assert check["same_algorithm"] is True
    assert store.list_studies()[0]["algorithm"] == res["algorithm"]
    assert "# algorithm:" in store.export_study_csv(sid)
    for row in check["rows"]:
        assert row["stored"] == row["from_source"] == row["from_mask"]
    # stored mask is bit-identical to a fresh binarisation of the stored source
    m = store.load_mask(data_dir / "research" / "studies" / sid / "mask-000.png")
    assert mask_sha256(m) == reopened["rows"][0]["mask_sha256"]
    assert [s["id"] for s in store.list_studies()] == [sid]
    exp = store.export_study_json(sid, include_images=True)
    assert exp["rows"][0]["source_base64"] and exp["rows"][0]["mask_png_base64"]
    assert "source_base64" not in store.export_study_json(sid)["rows"][0]
    csv_text = store.export_study_csv(sid)
    assert csv_text.splitlines()[0].startswith("# study:") and "dimension" in csv_text
    store.delete_study(sid)
    assert store.list_studies() == []
    with pytest.raises(FileNotFoundError):
        store.load_study(sid)


def test_store_rejects_bad_ids(data_dir):
    for bad in ("../x", "rs-../../etc", "rs-ABCDEF123456", "rs-0123456789ab/..", ""):
        with pytest.raises(store.StudyError):
            store.load_study(bad)
    with pytest.raises(store.StudyError):
        store.save_study("../../secrets", "x")
    with pytest.raises(FileNotFoundError):
        store.save_study("rb-0123456789ab", "x")


def test_staging_cleanup(data_dir):
    s = store.Staging()
    assert s.dir.exists()
    assert store.cleanup_staging(now=time.time() + 2 * store.STAGING_MAX_AGE_S) >= 1
    assert not s.dir.exists()


# ------------------------------------------------------------------ HTTP API


def test_api_batch_save_compare_export(client, images):
    r = _post_batch(client, list(images.items()))
    assert r.status_code == 200, r.text
    job = _wait(client, r.json()["id"])
    assert job["status"] == "completed", job
    res = job["result"]
    assert res["kind"] == "batch" and len(res["rows"]) == 3 and res["aggregate"]["n"] == 3
    row = res["rows"][0]
    for k in ("dimension", "ci95", "r_squared", "rows", "warnings", "mask_png", "threshold_used"):
        assert k in row
    assert row["rows"][0].keys() >= {"box_size", "count", "log_inv_size", "log_count", "used_in_fit"}

    csv_r = client.get(f"/api/research/batch/{job['id']}/export.csv")
    assert csv_r.status_code == 200 and "text/csv" in csv_r.headers["content-type"]
    lines = [ln for ln in csv_r.text.splitlines() if not ln.startswith("#")]
    assert lines[0].startswith("index,label,format") and len(lines) == 4
    js = client.get(f"/api/research/batch/{job['id']}/export.json").json()
    assert js["schema"] == "fractalforge.research-batch.v1" and "mask_png" not in js["rows"][0]

    s1 = client.post("/api/research/studies", json={"batch_id": res["batch_id"], "name": "A"}).json()
    r2 = _post_batch(client, list(images.items())[:2], threshold_mode="fixed", threshold=0.5, target="boundary")
    job2 = _wait(client, r2.json()["id"])
    s2 = client.post("/api/research/studies", json={"batch_id": job2["result"]["batch_id"], "name": "B"}).json()
    ids = {s["id"] for s in client.get("/api/research/studies").json()}
    assert {s1["id"], s2["id"]} <= ids

    got = client.get(f"/api/research/studies/{s1['id']}").json()
    assert [x["dimension"] for x in got["rows"]] == [x["dimension"] for x in res["rows"]]
    rc = client.post(f"/api/research/studies/{s1['id']}/recompute").json()
    assert rc["identical"] is True

    cmp_ = client.post("/api/research/studies/compare", json={"ids": [s1["id"], s2["id"]]}).json()
    assert len(cmp_["studies"]) == 2 and cmp_["same_params"] is False
    assert cmp_["studies"][0]["pooled"]["rows"] and cmp_["studies"][1]["delta_vs_first"] is not None
    assert client.post("/api/research/studies/compare", json={"ids": [s1["id"]]}).status_code == 422

    f = client.get(f"/api/research/studies/{s1['id']}/files/0/mask")
    assert f.status_code == 200 and f.content[:4] == b"\x89PNG"
    assert client.get(f"/api/research/studies/{s1['id']}/files/0/evil").status_code == 422
    assert client.get(f"/api/research/studies/{s1['id']}/files/99/source").status_code == 404
    full = client.get(f"/api/research/studies/{s1['id']}/export.json?images=true").json()
    assert full["rows"][0]["source_base64"]
    assert client.get(f"/api/research/studies/{s1['id']}/export.csv").status_code == 200
    for sid in (s1["id"], s2["id"]):
        assert client.delete(f"/api/research/studies/{sid}").status_code == 200
    assert client.get(f"/api/research/studies/{s1['id']}").status_code == 404


def test_api_batch_rejects_non_image(client, images):
    r = _post_batch(client, [("a.png", images["sierpinski.png"]), ("notes.png", b"hello, I am text")])
    assert r.status_code == 415 and "№2" in r.json()["detail"]
    body = r.json()
    assert body["code"] == "res_batch_file_rejected" and body["params"]["reason_code"] == "res_image_unreadable"
    en = client.post(
        "/api/research/batch",
        data={"threshold_mode": "otsu", "target": "set"},
        files=[("files", ("notes.png", b"hello", "application/octet-stream"))],
        headers={"Accept-Language": "en"},
    )
    assert en.status_code == 415 and en.json()["detail"].startswith("File #1")


def test_api_batch_rejects_oversized(client, images, monkeypatch):
    import backend.api.routes_research_batch as mod

    monkeypatch.setattr(mod, "LIMITS", dataclasses.replace(LIMITS, max_upload_bytes=10_000))
    r = _post_batch(client, [("big.png", images["sierpinski.png"] + b"\0" * 20_000)])
    assert r.status_code == 413


def test_api_batch_rejects_decompression_bomb(client, monkeypatch):
    import backend.api.routes_research_batch as mod

    monkeypatch.setattr(mod, "LIMITS", dataclasses.replace(LIMITS, max_upload_pixels=500 * 500))
    bomb = io.BytesIO()
    Image.new("1", (2000, 2000), 1).save(bomb, format="PNG")
    r = _post_batch(client, [("bomb.png", bomb.getvalue())])
    assert r.status_code == 415 and "бомбы" in r.json()["detail"]


def test_api_batch_path_like_filenames_are_not_paths(client, images):
    before = {p.resolve() for p in get_data_dir().rglob("*")}
    names = ["../../evil.png", "..\\..\\evil2.png", "/etc/passwd.png"]
    r = _post_batch(client, [(n, images["sierpinski.png"]) for n in names])
    assert r.status_code == 200, r.text
    job = _wait(client, r.json()["id"])
    res = job["result"]
    labels = [row["label"] for row in res["rows"]]
    assert labels == ["evil.png", "evil2.png", "passwd.png"]
    root = get_data_dir().resolve()
    created = {p.resolve() for p in get_data_dir().rglob("*")} - before
    assert created and all(root in p.parents for p in created)
    assert not any("evil" in p.name or "passwd" in p.name for p in created)
    staged = sorted(p.name for p in (root / "research" / "staging" / res["batch_id"]).iterdir())
    assert staged == [
        "batch.json",
        "mask-000.png",
        "mask-001.png",
        "mask-002.png",
        "src-000.png",
        "src-001.png",
        "src-002.png",
    ]
    assert not (root.parent / "evil.png").exists()


def test_api_batch_parameter_and_count_validation(client, images):
    one = [("a.png", images["sierpinski.png"])]
    assert _post_batch(client, one, threshold_mode="fixed").status_code == 422
    assert _post_batch(client, one, target="exterior").status_code == 422
    assert _post_batch(client, one, fit_min=64, fit_max=8).status_code == 422
    assert _post_batch(client, one * 25).status_code == 422
    assert client.post("/api/research/batch", data={"target": "set"}).status_code == 422
    assert client.get("/api/research/batch/nope/export.csv").status_code == 404
    assert client.post("/api/research/studies", json={"batch_id": "../../x"}).status_code == 422
    assert client.get("/api/research/studies/..%2F..%2Fetc").status_code in (404, 422)


def test_api_batch_cancel(client, images):
    r = _post_batch(client, [(f"{i}.png", images["sierpinski.png"]) for i in range(24)])
    jid = r.json()["id"]
    client.post(f"/api/jobs/{jid}/cancel")
    j = _wait(client, jid)
    assert j["status"] in ("cancelled", "completed")
    if j["status"] == "cancelled":
        assert client.get(f"/api/research/batch/{jid}/export.csv").status_code == 409
