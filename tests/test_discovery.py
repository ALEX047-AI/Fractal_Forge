"""Discovery Engine: reproducibility and metric sanity."""

import numpy as np
import pytest

from backend.core import FractalParams, compute_field
from backend.core.cancel import Cancelled, CancelToken
from backend.core.field import Field
from backend.discovery import evaluate, run_search
from backend.discovery.metrics import boundary_fit, boundary_fraction

BASE = {"fractal": "julia", "center_x": 0, "center_y": 0, "span": 3.2, "max_iter": 120}


def test_search_is_reproducible_for_same_seed():
    a = run_search(BASE, budget=24, seed=11, size=64)
    b = run_search(BASE, budget=24, seed=11, size=64)
    assert a["history"] == b["history"]
    assert [c["params"] for c in a["candidates"]] == [c["params"] for c in b["candidates"]]
    assert a["evaluations"] == 24


def test_different_seeds_explore_differently():
    a = run_search(BASE, strategy="random", budget=16, seed=1, size=64)
    b = run_search(BASE, strategy="random", budget=16, seed=2, size=64)
    assert [c["params"] for c in a["candidates"]] != [c["params"] for c in b["candidates"]]


def test_history_is_monotone_and_metrics_bounded():
    r = run_search(BASE, budget=20, seed=5, size=64)
    h = r["history"]
    assert all(h[i] <= h[i + 1] for i in range(len(h) - 1))
    for c in r["candidates"]:
        for k in ("entropy", "edge_density", "complexity", "diversity", "dimension", "score"):
            assert 0.0 <= c["metrics"][k] <= 1.0
        assert c["thumbnail"].startswith("data:image/png;base64,")
    assert "не доказательство" in r["disclaimer"]


def test_ranges_are_respected():
    space = {"c_re": [-0.2, -0.1, "lin", "float"], "c_im": [0.6, 0.7, "lin", "float"]}
    r = run_search(BASE, space=space, budget=12, seed=3, size=64)
    for c in r["candidates"]:
        assert -0.2 <= c["params"]["c_re"] <= -0.1 and 0.6 <= c["params"]["c_im"] <= 0.7


def test_uniform_image_scores_low():
    flat = Field("escape", np.full((64, 64), 3.0, np.float32), np.zeros((64, 64), bool), 100)
    rich = compute_field(
        FractalParams(fractal="julia", c_re=-0.8, c_im=0.156, center_x=0, center_y=0, span=3.2, max_iter=200), 96, 72
    )
    assert evaluate(flat)["score"] < evaluate(rich)["score"]


@pytest.mark.parametrize(
    "kw",
    [
        {"strategy": "magic"},
        {"budget": 1},
        {"space": {"bogus": [0, 1]}},
        {"space": {"c_re": [1, 0]}},
        {"size": 5000},
    ],
)
def test_invalid_configuration(kw):
    with pytest.raises(ValueError):
        run_search(BASE, **{"budget": 8, **kw})


def test_boundary_metrics_of_known_shapes():
    # a filled square: boundary = its perimeter, a 1-dimensional curve
    m = np.zeros((256, 256), bool)
    m[64:192, 64:192] = True
    f = Field("mask", np.zeros(m.shape, np.float32), m)
    assert boundary_fraction(f) == pytest.approx(4 * 127 / 256**2)
    fit = boundary_fit(f)
    # N(s) = 4·(128/s) − 4: the four corner boxes bend log N at large s, so the small-raster
    # estimate is biased upwards (≈ 1.09 here) — the reason the value is labelled an estimate
    assert fit is not None and 1.0 <= fit.dimension < 1.12
    # too small a boundary: no estimate instead of a meaningless number
    tiny = np.zeros((128, 128), bool)
    tiny[60:64, 60:64] = True
    assert boundary_fit(Field("mask", np.zeros(tiny.shape, np.float32), tiny)) is None


def test_descriptive_metrics_do_not_enter_the_score():
    f = compute_field(
        FractalParams(fractal="julia", c_re=-0.8, c_im=0.156, center_x=0, center_y=0, span=3.2, max_iter=200), 128, 96
    )
    m = evaluate(f)
    assert 0 < m["boundary_fraction"] < 1
    assert m["dimension_raw"] is not None and 1.0 <= m["dimension_raw"] <= 2.0
    lo, hi = m["dimension_ci95"]
    assert lo <= m["dimension_raw"] <= hi and m["dimension_scales"] >= 3 and 0 <= m["dimension_r2"] <= 1
    w = {"entropy": 1.0, "edge_density": 1.0, "complexity": 1.0, "diversity": 1.0, "dimension": 0.5}
    expected = sum(w[k] * m[k] for k in w) / sum(w.values())
    assert m["score"] == pytest.approx(expected)


def test_run_reports_versions_and_bilingual_disclaimer():
    r = run_search(BASE, budget=6, seed=1, size=64)
    algo = r["config"]["algorithm"]
    assert algo["name"] == "discovery-metrics" and algo["boxcount"]["name"] == "box-counting"
    assert r["disclaimer_i18n"]["code"] == "disc_disclaimer"
    assert r["disclaimer_i18n"]["text"]["en"].startswith("Candidates")


def test_search_can_be_cancelled():
    tok = CancelToken()
    tok.cancel()
    with pytest.raises(Cancelled):
        run_search(BASE, budget=50, seed=1, size=64, token=tok)
