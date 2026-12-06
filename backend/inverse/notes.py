"""Bilingual explanatory notes attached to inverse-search and discovery results.

A note is ``{"code", "params", "text": {"ru", "en"}}``; the code is a key of
``backend/messages/science.py``.  Results keep the historical ``notes`` field
(Russian strings) for compatibility and add ``notes_i18n`` with the full notes
(see docs/INVERSE_API_CONTRACT.md).
"""

from __future__ import annotations

from typing import Any

from ..errors import LANGS, render


def note(code: str, **params: Any) -> dict[str, Any]:
    return {"code": code, "params": params, "text": {lang: render(code, lang, params) for lang in LANGS}}


def join(parts: list[dict[str, Any]]) -> dict[str, str]:
    """Concatenate several notes into one text per language (used for the ambiguity message)."""
    return {lang: " ".join(p["text"][lang] for p in parts) for lang in LANGS}
