import numpy as np
import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.research import box_counting

client = TestClient(app, base_url="http://127.0.0.1")


def test_box_counting_square():
    mask = np.zeros((128, 128), dtype=bool)
    mask[16:112, 16:112] = True
    result = box_counting(mask)
    assert 1.5 < result["dimension_estimate"] < 2.2
    assert len(result["box_sizes"]) >= 3


def test_box_counting_empty_rejected():
    with pytest.raises(ValueError):
        box_counting(np.zeros((32, 32), dtype=bool))


def test_api_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_api_render_png():
    response = client.post("/api/render", json={"width": 64, "height": 64, "max_iter": 30})
    assert response.status_code == 200
    assert response.content[:8] == bytes([137, 80, 78, 71, 13, 10, 26, 10])


def test_api_research():
    response = client.post("/api/research/box-counting", json={"width": 128, "height": 128, "max_iter": 60})
    assert response.status_code == 200
    assert "dimension_estimate" in response.json()
