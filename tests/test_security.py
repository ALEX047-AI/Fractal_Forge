"""Local API protection: host check, origin check and the desktop session token."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from backend.main import app


@pytest.fixture()
def local():
    return TestClient(app, base_url="http://127.0.0.1:8000")


def test_foreign_host_is_rejected(local):
    # DNS rebinding: a hostile domain resolved to 127.0.0.1 keeps its own Host header.
    r = local.get("/api/health", headers={"Host": "evil.example:8000"})
    assert r.status_code == 403 and r.json()["code"] == "forbidden"
    assert local.get("/api/health").status_code == 200
    assert local.get("/api/health", headers={"Host": "localhost:8000"}).status_code == 200


def test_cross_origin_request_is_rejected(local):
    r = local.post("/api/formula/validate", json={"formula": "z^2+c"}, headers={"Origin": "https://evil.example"})
    assert r.status_code == 403
    same = local.post("/api/formula/validate", json={"formula": "z^2+c"},
                      headers={"Origin": "http://127.0.0.1:8000"})
    assert same.status_code != 403
    assert "access-control-allow-origin" not in {k.lower() for k in same.headers}


def test_session_token(monkeypatch, local):
    monkeypatch.setenv("FF_API_TOKEN", "s3cret-token")
    assert local.get("/api/health").status_code == 403
    assert local.get("/api/health", headers={"X-FF-Token": "wrong"}).status_code == 403
    assert local.get("/api/health", headers={"X-FF-Token": "s3cret-token"}).status_code == 200
    bad = local.get("/?ff_token=nope", follow_redirects=False)
    assert bad.status_code == 403
    ok = local.get("/?ff_token=s3cret-token", follow_redirects=False)
    assert ok.status_code == 303 and ok.headers["location"] == "/"
    cookie = ok.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    # the cookie set by the redirect authorises later API calls from the page
    assert local.get("/api/health").status_code == 200


def test_forbidden_message_is_localised(local):
    r = local.get("/api/health", headers={"Host": "evil.example", "Accept-Language": "en"})
    assert r.json()["detail"].startswith("Forbidden")


def test_all_subsystem_routes_are_mounted():
    paths = set(app.openapi()["paths"])
    for expected in ("/api/inverse/jobs", "/api/gpu/lut", "/api/research/batch"):
        assert expected in paths
