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

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def data_dir(tmp_path, monkeypatch):
    monkeypatch.setenv("FRACTALFORGE_DATA", str(tmp_path))
    return tmp_path
