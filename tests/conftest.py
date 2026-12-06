import os
import tempfile

import pytest

# Isolated data directory for every test session (projects, library, job files).
_TMP = tempfile.mkdtemp(prefix="ff-test-data-")
os.environ.setdefault("FRACTALFORGE_DATA", _TMP)


@pytest.fixture(scope="session")
def client():
    from fastapi.testclient import TestClient

    from backend.main import app

    # Loopback base URL: the server rejects non-loopback Host headers (DNS-rebinding protection).
    with TestClient(app, base_url="http://127.0.0.1") as c:
        yield c


@pytest.fixture()
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("FRACTALFORGE_DATA", str(tmp_path))
    return tmp_path
