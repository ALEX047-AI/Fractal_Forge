"""Deep zoom (perturbation theory): agreement with float64 and with exact fixed-point iteration,
glitch detection / rebasing, cancellation and the HTTP contract of the high-precision centre."""

import io
import json
from decimal import Decimal, localcontext

import numpy as np
import pytest
from PIL import Image

from backend.core import jit, perturb
from backend.core.cancel import Cancelled, CancelToken
from backend.core.compute import FractalParams, compute_field
from backend.core.escape import escape_field
from backend.core.viewport import Viewport

ENGINES = [True, False] if jit.AVAILABLE else [False]


def _iters(mu, inside):
    return np.where(inside, 0, np.nan_to_num(mu)).astype(np.int64)


def _field(fam, centre, du, dv, max_iter, *, c=0j, span, width, **kw):
    """Perturbation field of offsets (du, dv) around the exact decimal ``centre``; radius 4, integer counts."""
    cx, cy = (Decimal(v) for v in centre)
    ref = perturb.compute_reference(fam, cx, cy, max_iter, 4.0, c_param=c, span=span, width=width)
    return perturb.perturbation_field(fam, du, dv, max_iter, 4.0, reference=ref, smooth=False, **kw)


def _perturb_view(fam, centre, span, size, max_iter, *, use_fast, rebase=True, ref_at=None, c=0j):
    (cx, cy), (w, h) = centre, size
    vp = Viewport(float(cx), float(cy), span, w, h)
    du, dv = vp.offsets()
    if ref_at is not None:  # reference orbit at another point: shift the offsets accordingly
        du = du + (float(cx) - float(ref_at[0]))
        dv = dv + (float(cy) - float(ref_at[1]))
        cx, cy = ref_at
    return _field(fam, (cx, cy), du, dv, max_iter, c=c, span=span, width=w, use_fast=use_fast, rebase=rebase)


@pytest.mark.parametrize("use_fast", ENGINES)
def test_moderate_zoom_equals_float64(use_fast):
    """span 1e-6: float64 still resolves the pixels, so both methods must agree."""
    cx, cy, span, w, h, it = "-0.7436438870371587", "0.1318259042053120", 1e-6, 160, 120, 1500
    mu, ins, info = _perturb_view("mandelbrot", (cx, cy), span, (w, h), it, use_fast=use_fast)
    vp = Viewport(float(cx), float(cy), span, w, h)
    ref_mu, ref_ins = escape_field("mandelbrot", vp.complex_grid(), it, 4.0, smooth=False)
    a, b = _iters(mu, ins), _iters(ref_mu, ref_ins)
    assert (a == b).mean() >= 0.99
    assert 0.05 < ins.mean() < 0.95  # a non-trivial view (both interior and exterior)
    assert info["reference_length"] > 10


@pytest.mark.parametrize("use_fast", ENGINES)
def test_julia_moderate_zoom_equals_float64(use_fast):
    c = complex(-0.8, 0.156)
    cx, cy, span, w, h, it = "0.1", "0.2", 1e-5, 96, 64, 800
    mu, ins, _ = _perturb_view("julia", (cx, cy), span, (w, h), it, use_fast=use_fast, c=c)
    vp = Viewport(float(cx), float(cy), span, w, h)
    ref_mu, ref_ins = escape_field("julia", vp.complex_grid(), it, 4.0, c_param=c, smooth=False)
    assert (_iters(mu, ins) == _iters(ref_mu, ref_ins)).mean() >= 0.99


def _sample_exact(fam, centre, span, size, it, *, c=0j, n=40, seed=0):
    """Compare perturbation with direct fixed-point iteration on a random pixel sample."""
    (cx, cy), (w, h) = centre, size
    mu, ins, info = _field(fam, centre, *Viewport(0.0, 0.0, span, w, h).offsets(), it, c=c, span=span, width=w)
    got = _iters(mu, ins)
    vp = Viewport(0.0, 0.0, span, w, h)
    du, dv = vp.offsets()
    rng = np.random.default_rng(seed)
    bits = perturb.precision_bits(span, w)
    same = 0
    escaped = 0
    for k in rng.choice(w * h, n, replace=False):
        j, i = divmod(int(k), w)
        with localcontext() as ctx:
            ctx.prec = 600
            x = Decimal(cx) + Decimal(float(du[j, i]))
            y = Decimal(cy) + Decimal(float(dv[j, i]))
        exact = perturb.direct_hp_escape(fam, x, y, it, 4.0, bits=bits, c_param=c)
        same += int(exact == got[j, i])
        escaped += int(exact > 0)
    return same, escaped, info


@pytest.mark.parametrize("depth", [20, 40, 100, 290])
def test_deep_sample_matches_exact_iteration(depth):
    # Misiurewicz point c = i (+ a non-trivial offset): structure at every depth, escapes after ~2.7·depth steps
    cx = "-" + "0." + "0" * (depth + 1) + "31415926535"
    cy = "1." + "0" * (depth + 1) + "27182818284"
    span = float(f"1e-{depth}")
    same, escaped, info = _sample_exact("mandelbrot", (cx, cy), span, (64, 48), 2000)
    assert same == 40, (same, info)
    assert escaped >= 30  # the sample really exercises escaping orbits


def test_julia_deep_sample_matches_exact_iteration():
    c = complex(0.0, 1.0)  # dendrite; z = i lies in the Julia set
    centre = ("0." + "0" * 22 + "17", "1." + "0" * 22 + "9")
    same, escaped, _ = _sample_exact("julia", centre, 1e-20, (48, 32), 2000, c=c)
    assert same == 40 and escaped >= 30


@pytest.mark.parametrize("use_fast", ENGINES)
def test_glitch_detection_and_rebasing(use_fast):
    """Reference orbit at an escaping point: without rebasing the pixels that outlive the
    reference (and those that pass near 0) are glitched; with rebasing they are correct."""
    cx, cy, span, w, h, it = -0.745, 0.11, 0.02, 120, 90, 300
    ref_at = ("-0.745", "0.12")  # outside the view, escapes after 60 iterations
    vp = Viewport(cx, cy, span, w, h)
    exact = _iters(*escape_field("mandelbrot", vp.complex_grid(), it, 4.0, smooth=False))
    centre = (repr(cx), repr(cy))
    mu0, ins0, info0 = _perturb_view(
        "mandelbrot", centre, span, (w, h), it, use_fast=use_fast, rebase=False, ref_at=ref_at
    )
    mu1, ins1, info1 = _perturb_view(
        "mandelbrot", centre, span, (w, h), it, use_fast=use_fast, rebase=True, ref_at=ref_at
    )
    bad = (_iters(mu0, ins0) == exact).mean()
    good = (_iters(mu1, ins1) == exact).mean()
    assert info0["glitches_detected"] > 0.1 * w * h
    assert bad < 0.9
    assert good >= 0.99
    assert info1["rebased_pixels"] > 0


def test_compute_field_uses_perturbation_only_when_needed():
    base = {
        "fractal": "mandelbrot",
        "max_iter": 300,
        "center_x": -0.75,
        "center_y": 0.1,
        "center_x_hp": "-0.75",
        "center_y_hp": "0.1",
    }
    f = compute_field(FractalParams(**base, span=1e-3), 64, 48)
    assert "perturbation" not in f.meta  # float64 is sufficient
    g = compute_field(
        FractalParams(
            **{
                **base,
                "center_x_hp": "-0.7436438870371587",
                "center_y_hp": "0.1318259042053120",
                "center_x": -0.7436438870371587,
                "center_y": 0.131825904205312,
            },
            span=1e-15,
        ),
        64,
        48,
    )
    assert g.meta["engine"].startswith("perturbation") and g.meta["precision_ok"] is True
    assert g.meta["perturbation"]["bits"] >= 100
    # without hp strings the old float64 path (and its precision warning) is kept
    h = compute_field(FractalParams(fractal="mandelbrot", max_iter=100, span=1e-15, center_x=-0.74), 32, 24)
    assert h.meta["precision_ok"] is False and "perturbation" not in h.meta
    # other families ignore the hp centre
    k = compute_field(FractalParams(**{**base, "fractal": "tricorn"}, span=1e-15), 16, 16)
    assert "perturbation" not in k.meta


def test_deep_cancellation():
    tok = CancelToken()
    tok.cancel()
    p = FractalParams(
        fractal="mandelbrot", center_x=0.0, center_y=1.0, center_x_hp="0", center_y_hp="1", span=1e-30, max_iter=500
    )
    with pytest.raises(Cancelled):
        compute_field(p, 64, 48, tok)


def test_hp_validation():
    for bad in ("abc", "1e", "--1", "1.2.3", "nan", "inf", "0x10", "1" * 1200, "2000000", ""):
        with pytest.raises(ValueError):
            perturb.parse_hp(bad)
    assert perturb.parse_hp(" -0.5e-3 ") == Decimal("-0.0005")
    with pytest.raises(ValueError):
        FractalParams(center_x_hp="0.1").validate()


def test_api_hp_round_trip(client):
    req = {
        "fractal": "mandelbrot",
        "center_x": 0.0,
        "center_y": 1.0,
        "center_x_hp": "-0." + "0" * 31 + "314",
        "center_y_hp": "1." + "0" * 31 + "27",
        "span": 1e-30,
        "max_iter": 400,
        "width": 64,
        "height": 48,
    }
    r = client.post("/api/render", json=req)
    assert r.status_code == 200
    stats = json.loads(r.headers["X-FF-Stats"])
    assert stats["engine"].startswith("perturbation") and stats["precision_ok"] is True
    meta = json.loads(Image.open(io.BytesIO(r.content)).text["fractalforge"])
    assert meta["params"]["center_x_hp"] == req["center_x_hp"] and meta["params"]["center_y_hp"] == req["center_y_hp"]
    for bad in (
        {"center_x_hp": "1,5", "center_y_hp": "0"},
        {"center_x_hp": "0.1"},
        {"center_x_hp": "1e99999", "center_y_hp": "0"},
        {"center_x_hp": 12, "center_y_hp": "0"},
    ):
        assert (
            client.post("/api/render", json={**req, "center_x_hp": None, "center_y_hp": None, **bad}).status_code == 422
        )


def test_project_keeps_hp_centre(client):
    hp = {"center_x_hp": "-1.7400000000000000000000000000012", "center_y_hp": "0.0000000000000000000000000000034"}
    proj = {
        "schema_version": "fractalforge.project.v2",
        "name": "deep",
        "fractal": {"fractal": "mandelbrot", "span": 1e-28, **hp},
        "color": {},
    }
    saved = client.post("/api/projects", json=proj).json()
    back = client.get(f"/api/projects/{saved['id']}").json()
    assert back["fractal"]["center_x_hp"] == hp["center_x_hp"] and back["fractal"]["center_y_hp"] == hp["center_y_hp"]


def test_tiled_export_keeps_exact_tile_centres():
    from backend.render.pipeline import _tile_params

    p = FractalParams(fractal="mandelbrot", center_x=0.0, center_y=1.0, center_x_hp="0", center_y_hp="1", span=1e-40)
    q = _tile_params(p, 100, 100, 0, 10)
    with localcontext() as ctx:
        ctx.prec = 400
        assert Decimal(q.center_y_hp) - Decimal(1) == Decimal(45.0 * (1e-40 / 100))  # 45 rows above the centre, exact
    assert Decimal(q.center_x_hp) == 0
