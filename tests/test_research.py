"""Research Engine: box-counting on reference structures, reproducibility, images."""

import io
import math

import numpy as np
import pytest
from PIL import Image

from backend.research import (
    box_count_dimension,
    box_counting,
    count_boxes,
    measure_fractal,
    measure_image,
    resolution_study,
    run_validation,
    sensitivity,
    to_csv,
)
from backend.research.boxcount import linear_fit
from backend.research.experiments import otsu
from backend.research.references import reference_mask

# Tolerances on a 1024 px raster (documented in docs/RESEARCH.md)
TOL_1024 = {
    "square": 0.01,
    "segment": 0.05,
    "circle": 0.03,
    "sierpinski": 0.08,
    "carpet": 0.02,
    "cantor": 0.07,
    "koch": 0.06,
}


def test_linear_fit_exact_line():
    x = np.array([0.0, 1, 2, 3, 4])
    slope, intercept, r2, stderr, _ci = linear_fit(x, 1.5 * x + 2)
    assert slope == pytest.approx(1.5) and intercept == pytest.approx(2) and r2 == pytest.approx(1)
    assert stderr == pytest.approx(0, abs=1e-12)


def test_count_boxes_known_values():
    m = np.zeros((16, 16), bool)
    m[0, 0] = m[15, 15] = True
    assert count_boxes(m, 1) == 2
    assert count_boxes(m, 8) == 2
    assert count_boxes(m, 16) == 1
    full = np.ones((16, 16), bool)
    assert count_boxes(full, 4) == 16


def test_validation_suite_within_tolerance():
    rows = {r["id"]: r for r in run_validation(1024)}
    for rid, tol in TOL_1024.items():
        assert abs(rows[rid]["error"]) < tol, (rid, rows[rid]["estimate"], rows[rid]["theory"])
        assert rows[rid]["r_squared"] > 0.98


@pytest.mark.parametrize("rid", ["sierpinski", "cantor", "koch"])
def test_estimate_converges_with_resolution(rid):
    from backend.research.references import REFERENCES

    theory = {r["id"]: r["theory"] for r in REFERENCES}[rid]
    errs = []
    for n in (512, 2048):
        res = box_count_dimension(reference_mask(rid, n), fit_min=2, fit_max=n // 8)
        errs.append(abs(res.dimension - theory))
    assert errs[1] < errs[0]


def test_ci_contains_estimate_and_warnings():
    r = box_count_dimension(reference_mask("sierpinski", 512), fit_min=2, fit_max=64)
    assert r.ci95[0] < r.dimension < r.ci95[1]
    small = np.zeros((64, 64), bool)
    small[10:50, 10:50] = True
    w = box_count_dimension(small).warnings
    assert any("разрешение" in x.lower() for x in w)


def test_invalid_masks():
    with pytest.raises(ValueError):
        box_count_dimension(np.zeros((64, 64), bool))
    with pytest.raises(ValueError):
        box_count_dimension(np.ones((64, 64), bool))
    with pytest.raises(ValueError):
        box_count_dimension(np.zeros((4, 4), bool))
    m = np.zeros((128, 128), bool)
    m[3, 3] = True
    with pytest.raises(ValueError):
        box_count_dimension(m, fit_min=64, fit_max=64)


def test_legacy_box_counting_contract():
    m = np.zeros((128, 128), bool)
    m[16:112, 16:112] = True
    r = box_counting(m)
    for k in ("dimension_estimate", "r_squared", "box_sizes", "occupied_boxes", "method", "warning"):
        assert k in r
    assert 1.5 < r["dimension_estimate"] < 2.2


def test_measure_fractal_is_reproducible():
    params = {"fractal": "julia", "c_re": -0.4, "c_im": 0.6, "center_x": 0, "center_y": 0, "span": 3.2, "max_iter": 150}
    a = measure_fractal(params, 256, 256, "boundary")
    b = measure_fractal(params, 256, 256, "boundary")
    assert a["dimension"] == b["dimension"] and a["rows"] == b["rows"]
    assert a["config_hash"] == b["config_hash"]
    assert a["mask_png"].startswith("data:image/png;base64,")


def test_measure_reports_reference_for_sierpinski():
    r = measure_fractal(
        {"fractal": "sierpinski", "center_x": 0, "center_y": 0.2, "span": 2.2, "depth": 12},
        1024,
        1024,
        "set",
        fit_min=2,
        fit_max=128,
        include_mask=False,
    )
    assert r["reference"]["value"] == pytest.approx(math.log(3) / math.log(2))
    assert abs(r["reference"]["deviation"]) < 0.1


def test_boundary_vs_set_targets_differ():
    p = {"fractal": "mandelbrot", "center_x": -0.6, "center_y": 0, "span": 3.4, "max_iter": 200}
    s = measure_fractal(p, 256, 256, "set", include_mask=False)
    b = measure_fractal(p, 256, 256, "boundary", include_mask=False)
    assert s["dimension"] > b["dimension"]
    assert s["target_label"] != b["target_label"]


def test_resolution_and_sensitivity_studies():
    p = {"fractal": "koch", "center_x": 0, "center_y": 0, "span": 2.6, "depth": 6}
    rs = resolution_study(p, [128, 256, 512], "set")
    assert [r["resolution"] for r in rs["rows"]] == [128, 256, 512]
    sv = sensitivity({"fractal": "mandelbrot", "center_x": -0.6, "span": 3.4}, "max_iter", [20, 60, 200], 128)
    assert len(sv["rows"]) == 3 and sv["summary"]["range"] >= 0
    with pytest.raises(ValueError):
        sensitivity(p, "formula", [1, 2], 128)


def _png(mask: np.ndarray) -> bytes:
    img = Image.fromarray(np.where(mask, 0, 255).astype(np.uint8), "L")  # dark structure on white
    out = io.BytesIO()
    img.save(out, format="PNG")
    return out.getvalue()


def test_image_measurement_with_otsu_and_roi():
    m = reference_mask("sierpinski", 512)
    r = measure_image(_png(m))
    assert 0.1 < r["image"]["threshold"] < 0.9
    assert abs(r["dimension"] - 1.585) < 0.15
    r2 = measure_image(_png(m), roi=(0, 0, 256, 256))
    assert r2["image"]["width"] == 256
    with pytest.raises(ValueError):
        measure_image(b"not an image")
    with pytest.raises(ValueError):
        measure_image(_png(m), roi=(0, 0, 9999, 10))


def test_otsu_bimodal():
    g = np.concatenate([np.full(500, 0.2), np.full(500, 0.8)])
    assert 0.2 < otsu(g) < 0.8


def test_csv_output():
    text = to_csv([{"box_size": 2, "count": 10, "x": 0.123456789012345}], meta={"D": 1.5})
    lines = text.strip().splitlines()
    assert lines[0].startswith("# D:")
    assert lines[1] == "box_size,count,x"
    assert lines[2].startswith("2,10,0.123456789")


def test_results_record_the_estimator_version():
    from backend import ENGINE_VERSION
    from backend.research.boxcount import BOXCOUNT_VERSION

    res = box_count_dimension(reference_mask("sierpinski", 256)).as_dict()
    assert res["algorithm"] == {"name": "box-counting", "version": BOXCOUNT_VERSION, "engine": ENGINE_VERSION}
    m = measure_fractal(
        {"fractal": "sierpinski", "center_x": 0, "center_y": 0.2, "span": 2.2}, 256, 256, "set", include_mask=False
    )
    assert m["config"]["algorithm"]["version"] == BOXCOUNT_VERSION
