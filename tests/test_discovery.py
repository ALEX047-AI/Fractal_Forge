"""Discovery Engine: reproducibility and metric sanity."""
import numpy as np
import pytest

from backend.core import FractalParams, compute_field
from backend.core.field import Field
from backend.discovery import evaluate, run_search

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
    rich = compute_field(FractalParams(fractal="julia", c_re=-0.8, c_im=0.156, center_x=0, center_y=0, span=3.2,
                                       max_iter=200), 96, 72)
    assert evaluate(flat)["score"] < evaluate(rich)["score"]


@pytest.mark.parametrize("kw", [dict(strategy="magic"), dict(budget=1), dict(space={"bogus": [0, 1]}),
                                dict(space={"c_re": [1, 0]}), dict(size=5000)])
def test_invalid_configuration(kw):
    with pytest.raises(ValueError):
        run_search(BASE, **{"budget": 8, **kw})
