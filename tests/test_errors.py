"""Machine error codes and localisation of user-facing messages."""

from __future__ import annotations

import re
import string
from pathlib import Path

import pytest

from backend.errors import FFError, payload, pick_lang, render
from backend.messages import CATALOG
from backend.messages.core import MESSAGES as CORE_MESSAGES

ROOT = Path(__file__).resolve().parent.parent


def test_catalogue_entries_have_both_languages():
    for code, (ru, en) in CATALOG.items():
        assert ru.strip() and en.strip(), code
        assert ru != en or code == "invalid_value", code


def test_render_and_language_choice():
    assert pick_lang("en-US,en;q=0.9") == "en"
    assert pick_lang("ru-RU") == "ru" and pick_lang(None) == "ru"
    err = FFError("invalid_value", detail="x")
    assert isinstance(err, ValueError)
    assert payload(err, "en") == {"code": "invalid_value", "detail": "Invalid value: x", "params": {"detail": "x"}}
    assert render("not_found", "ru") == "Объект не найден"
    with pytest.raises(KeyError):
        FFError("no_such_code")


_CORE_SOURCES = [
    (ROOT / "backend").glob(f"{pkg}/*.py") for pkg in ("core", "formula", "render", "storage", "animation")
]


def test_every_code_raised_by_the_engine_is_in_the_catalogue():
    """A typo in a code would turn a user error into a KeyError (HTTP 500) at run time."""
    files = [p for group in _CORE_SOURCES for p in group] + [
        ROOT / "backend" / name
        for name in ("jobs.py", "engine.py", "api/routes.py", "api/routes_gpu.py", "api/schemas.py")
    ]
    pattern = re.compile(r'\b(?:FFError|FormulaError|ProjectError|render)\(\s*"([a-z0-9_]+)"')
    codes = {code for f in files for code in pattern.findall(f.read_text(encoding="utf-8"))}
    codes |= {
        code for f in files for code in re.findall(r'"((?:job|formula_warn)_[a-z_]+)"', f.read_text(encoding="utf-8"))
    }
    assert len(codes) > 80
    assert sorted(codes - CATALOG.keys()) == []


def test_core_messages_have_matching_placeholders():
    for code, (ru, en) in CORE_MESSAGES.items():
        fields = [{name for _, name, _, _ in string.Formatter().parse(t) if name} for t in (ru, en)]
        assert fields[0] == fields[1], code
