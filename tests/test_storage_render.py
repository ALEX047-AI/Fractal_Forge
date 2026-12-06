"""Project storage (versioning, migration, corruption) and the rendering pipeline."""

import io
import json

import numpy as np
import pytest
from PIL import Image

from backend.animation import timeline
from backend.core import FractalParams, compute_field
from backend.errors import FFError, render
from backend.render.colorize import ColorParams, colorize
from backend.render.palettes import BUILTIN, build_lut, validate_stops
from backend.render.pipeline import encode, render_rgb, render_tiled
from backend.storage import projects as store


def test_project_roundtrip(data_dir):
    saved = store.save(
        {
            "schema_version": store.SCHEMA,
            "name": "Тест",
            "fractal": {"fractal": "julia", "c_re": 0.1},
            "color": {"palette": "aurora"},
            "bookmarks": [{"id": "b1", "name": "x"}],
        }
    )
    loaded = store.load(saved["id"])
    assert loaded["name"] == "Тест" and loaded["fractal"]["fractal"] == "julia" and loaded["fractal"]["c_re"] == 0.1
    assert loaded["bookmarks"][0]["id"] == "b1"
    assert loaded["schema_version"] == "fractalforge.project.v2"
    assert [p["id"] for p in store.list_projects()] == [saved["id"]]
    store.delete(saved["id"])
    with pytest.raises(FileNotFoundError):
        store.load(saved["id"])


def test_migration_from_mvp_v1():
    v1 = {
        "schema_version": "fractalforge.project.v1",
        "render": {
            "model": "julia",
            "width": 800,
            "height": 600,
            "center_x": 0.1,
            "center_y": 0.2,
            "span": 2.5,
            "max_iter": 120,
            "c_real": -0.7,
            "c_imag": 0.27,
            "palette": "fire",
        },
    }
    p = store.normalize(v1)
    assert p["fractal"]["fractal"] == "julia" and p["fractal"]["c_re"] == -0.7 and p["fractal"]["span"] == 2.5
    assert p["color"]["palette"] == "fire" and p["migrated_from"] == "fractalforge.project.v1"


def test_migration_from_base44_prototype():
    b44 = {
        "view": {"type": "mandelbrot", "centerX": -0.743643887, "centerY": 0.131825904, "zoom": 420, "maxIter": 420},
        "paletteId": "aurora",
        "name": "Seahorse",
    }
    p = store.normalize(b44)
    assert p["fractal"]["span"] == pytest.approx(3.4 / 420)
    assert p["fractal"]["center_y"] == pytest.approx(0.131825904)


@pytest.mark.parametrize(
    ("raw", "code"),
    [
        (b"{not json", "project_corrupt"),
        (b"[1,2,3]", "project_not_object"),
        (json.dumps({"schema_version": "fractalforge.project.v9"}).encode(), "project_version_unsupported"),
        (
            json.dumps({"schema_version": "fractalforge.project.v2", "fractal": {"max_iter": -5}}).encode(),
            "project_bad_params",
        ),
        (
            json.dumps({"schema_version": "fractalforge.project.v2", "bookmarks": "x"}).encode(),
            "project_section_not_list",
        ),
        (
            json.dumps(
                {"schema_version": "fractalforge.project.v2", "color": {"stops": [{"pos": 2, "color": "#fff"}]}}
            ).encode(),
            "project_bad_palette",
        ),
    ],
)
def test_corrupted_and_incompatible_files(raw, code):
    with pytest.raises(store.ProjectError) as e:
        store.parse_bytes(raw)
    assert e.value.code == code
    assert e.value.status == 422


def test_project_error_text_in_both_languages():
    with pytest.raises(store.ProjectError) as e:
        store.parse_bytes(b"[1,2,3]")
    assert render(e.value.code, "ru") == "Файл проекта должен содержать JSON-объект"
    assert render(e.value.code, "en") == "A project file must contain a JSON object"


def test_hold_easing_and_keyframe_times():
    kfs = [
        {"time": 0, "params": {"max_iter": 10, "fractal": "julia"}},
        {"time": 1, "params": {"max_iter": 20, "fractal": "mandelbrot"}, "easing": "hold"},
        {"time": 2, "params": {"max_iter": 40, "fractal": "julia"}, "easing": "linear"},
    ]
    assert timeline.state_at(kfs, 0.5)[0]["max_iter"] == 10  # hold keeps the previous value
    assert timeline.state_at(kfs, 1.0)[0] == {"max_iter": 20, "fractal": "mandelbrot"}  # exactly keyframe 1
    assert timeline.state_at(kfs, 1.5)[0]["max_iter"] == 30
    with pytest.raises(FFError) as e:
        timeline.state_at(kfs, float("nan"))
    assert e.value.code == "keyframe_time_invalid"


def test_ids_cannot_escape_data_dir(data_dir):
    for bad in ("../x", "..\\evil", "a/b", "x" * 100, "UPPER"):
        with pytest.raises(store.ProjectError):
            store.load(bad)


def test_autosave_and_library(data_dir):
    assert store.load_autosave() is None
    store.save_autosave({"schema_version": store.SCHEMA, "name": "auto"})
    assert store.load_autosave()["name"] == "auto"
    item = store.library_put(
        "palettes", {"name": ["Мой", "Mine"], "stops": [{"pos": 0, "color": "#000000"}, {"pos": 1, "color": "#FFFFFF"}]}
    )
    assert store.library_list("palettes")[0]["id"] == item["id"]
    with pytest.raises(store.ProjectError):
        store.library_put("palettes", {"name": "bad", "stops": [{"pos": 0, "color": "red"}]})
    with pytest.raises(store.ProjectError):
        store.library_put("unknown", {"name": "x"})
    store.library_delete("palettes", item["id"])
    assert store.library_list("palettes") == []


def test_palettes_and_luts():
    assert len(BUILTIN) >= 10
    for p in BUILTIN:
        lut = build_lut(p["stops"])
        assert lut.shape == (2048, 3)
    lut = build_lut([{"pos": 0, "color": "#000000"}, {"pos": 1, "color": "#ffffff"}], "step")
    assert set(map(tuple, lut)) == {(0, 0, 0), (255, 255, 255)}
    with pytest.raises(ValueError):
        validate_stops([{"pos": 0, "color": "#000000"}])


def test_palette_never_changes_mathematics():
    p = FractalParams(fractal="mandelbrot", max_iter=120)
    f1 = compute_field(p, 80, 60)
    imgs = [
        colorize(f1, ColorParams(palette=pid, color_mode=m))
        for pid in ("cosmic", "fire")
        for m in ("cyclic", "normalized", "log", "histogram")
    ]
    f2 = compute_field(p, 80, 60)
    assert np.array_equal(np.nan_to_num(f1.value, nan=-1), np.nan_to_num(f2.value, nan=-1))
    assert len({im.tobytes() for im in imgs}) == len(imgs)


@pytest.mark.parametrize("fam", ["mandelbrot", "newton", "lyapunov", "sierpinski", "fern"])
def test_tiled_render_matches_direct_render(fam):
    from backend.core import registry

    p = FractalParams(fractal=fam, **registry.get(fam)["view"], max_iter=80, points=60000)
    cp = ColorParams(palette="aurora")
    direct, _ = render_rgb(p, cp, 160, 120, use_cache=False)
    tiled = render_tiled(p, cp, 160, 120, tile_rows=32, force_tiles=True)
    if fam == "fern":  # rendered in one piece by design (density normalisation)
        assert np.array_equal(direct, tiled)
    else:
        assert (direct != tiled).any(axis=2).mean() < 0.002


def test_supersampling_and_encoding():
    p = FractalParams(fractal="julia", c_re=-0.8, c_im=0.156, center_x=0, center_y=0, span=3.2, max_iter=100)
    rgb, stats = render_rgb(p, ColorParams(), 64, 48, supersample=2)
    assert rgb.shape == (48, 64, 3) and stats["supersample"] == 2
    png = encode(rgb, "png", metadata={"params": {"fractal": "julia"}})
    im = Image.open(io.BytesIO(png))
    assert json.loads(im.text["fractalforge"])["params"]["fractal"] == "julia"
    jpg = encode(rgb, "jpeg", 80)
    assert jpg[:3] == b"\xff\xd8\xff"
    with pytest.raises(ValueError):
        encode(rgb, "bmp")
