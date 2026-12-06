"""User-facing errors with stable machine codes and RU/EN messages.

Every error that can reach the user is raised as :class:`FFError` with a code
from the message catalogue (``backend/messages``).  The HTTP layer renders it as
``{"code": ..., "detail": <localised text>, "params": {...}}`` using the
request's ``Accept-Language`` (Russian unless the client asks for English), so
the UI never has to parse free text.

``FFError`` subclasses ``ValueError`` on purpose: the computational modules are
also used as a library, and callers that already catch ``ValueError`` keep
working.
"""

from __future__ import annotations

from typing import Any

from .messages import CATALOG

LANGS = ("ru", "en")


class FFError(ValueError):
    """An invalid request or input, identified by a catalogue ``code``."""

    def __init__(self, code: str, status: int = 422, **params: Any) -> None:
        if code not in CATALOG:
            raise KeyError(f"unknown error code: {code}")
        self.code = code
        self.status = status
        self.params = params
        super().__init__(render(code, "ru", params))


def render(code: str, lang: str, params: dict[str, Any] | None = None) -> str:
    """Localised text of ``code``; unknown placeholders are left verbatim."""
    ru, en = CATALOG[code]
    template = en if lang == "en" else ru
    try:
        return template.format(**(params or {}))
    except (KeyError, IndexError):
        return template


def pick_lang(accept_language: str | None) -> str:
    """``en`` when the client prefers English, otherwise ``ru`` (the project's primary language)."""
    if not accept_language:
        return "ru"
    first = accept_language.split(",")[0].strip().lower()
    return "en" if first.startswith("en") else "ru"


def payload(exc: FFError, lang: str) -> dict[str, Any]:
    return {"code": exc.code, "detail": render(exc.code, lang, exc.params), "params": _jsonable(exc.params)}


def _jsonable(params: dict[str, Any]) -> dict[str, Any]:
    return {k: v if isinstance(v, (str, int, float, bool)) or v is None else str(v) for k, v in params.items()}
