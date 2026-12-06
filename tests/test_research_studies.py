"""Numerical audit of box-counting (backend/research/studies.py): helpers and a quick run."""

import json
import math

import numpy as np
import pytest

from backend.research import studies as S  # noqa: N812 - short alias of the module under test
from backend.research.references import reference_mask


def test_thicken_widths():
    m = np.zeros((10, 10), bool)
    m[5, 5] = True
    assert S.thicken(m, 1).sum() == 1
    assert S.thicken(m, 2).sum() == 4
    assert S.thicken(m, 3).sum() == 9
    with pytest.raises(ValueError):
        S.thicken(m, 0)


def test_gray_conversions_and_antialiasing():
    m = reference_mask("square", 64)
    g = S.mask_to_gray(m)
    assert g[m].max() == 0.0 and g[~m].min() == 1.0
    aa = S.antialiased_gray("koch", 64, 4)
    assert aa.shape == (64, 64) and 0.0 <= aa.min() < 1.0 and aa.max() == 1.0
    assert ((aa > 0) & (aa < 1)).any()  # partial coverage → intermediate gray levels


def test_jpeg_roundtrip_is_lossy_but_close():
    g = S.antialiased_gray("sierpinski", 128, 2)
    j = S.jpeg_roundtrip(g, 40)
    assert j.shape == g.shape and not np.array_equal(j, g)
    assert np.abs(j - g).mean() < 0.1
    with pytest.raises(ValueError):
        S.jpeg_roundtrip(g, 0)


def test_noise_generators_are_seeded():
    g = np.full((200, 200), 0.5)
    a = S.add_gaussian_noise(g, 0.1, 3)
    assert np.array_equal(a, S.add_gaussian_noise(g, 0.1, 3))
    assert not np.array_equal(a, S.add_gaussian_noise(g, 0.1, 4))
    assert np.array_equal(S.add_gaussian_noise(g, 0.0, 1), g)
    sp = S.salt_and_pepper(g, 0.1, 1)
    frac = (sp != 0.5).mean()
    assert 0.08 < frac < 0.12
    assert abs((sp == 0).mean() - (sp == 1).mean()) < 0.02
    with pytest.raises(ValueError):
        S.salt_and_pepper(g, 1.5, 1)
    assert S.changed_fraction(g, sp) == pytest.approx(frac)


def test_median_removes_isolated_salt():
    g = np.ones((50, 50))
    g[10, 10] = 0.0
    assert S.median3(g).min() == 1.0


def test_estimate_and_study_sections_small():
    e = S.estimate(reference_mask("sierpinski", 256))
    assert e["fit_range"] == [2, 32] and e["ci_low"] < e["D"] < e["ci_high"]
    rows = S.study_resolution(["sierpinski"], [128, 256])
    assert [r["n"] for r in rows] == [128, 256]
    assert rows[0]["error"] == pytest.approx(rows[0]["D"] - math.log(3) / math.log(2))
    unc = S.study_uncertainty(["koch"], 256)
    assert [r["scales"] for r in unc] == list(range(3, 3 + len(unc)))
    th = S.study_thickness(["square"], 128, [1, 2])
    assert th[0]["theory"] == 1.0  # boundary of a filled square


def test_run_all_quick_and_cli(tmp_path):
    out = tmp_path / "study.json"
    assert S.main(["--quick", "--out", str(out)]) == 0
    data = json.loads(out.read_text(encoding="utf-8"))
    assert data["schema"] == S.SCHEMA and data["quick"] is True
    assert set(data["sections"]) == {
        "resolution",
        "fit_range",
        "threshold",
        "thickness",
        "jpeg",
        "noise",
        "uncertainty",
        "grid_shift",
    }
    for name, rows in data["sections"].items():
        assert rows, name
    # strict JSON (no NaN) and numbers come from runs: re-running gives identical values
    again = S.run_all(quick=True)
    assert again["sections"]["noise"][0]["D"] == data["sections"]["noise"][0]["D"]
    assert S.clean_json({"a": float("nan"), "b": (np.float64(1.5), np.int64(2))}) == {"a": None, "b": [1.5, 2]}
