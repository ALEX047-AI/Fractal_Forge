"""Machine error codes and localisation of user-facing messages."""
from __future__ import annotations

import pytest

from backend.errors import FFError, payload, pick_lang, render
from backend.messages import CATALOG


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
