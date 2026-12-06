"""Protection of the local HTTP API.

The server only listens on the loopback interface, but any web page open in
the user's browser can still send requests to ``127.0.0.1``.  Three checks
close that gap:

* **Host check** — a request whose ``Host`` header is not a loopback name is
  rejected. This defeats DNS-rebinding, where a hostile domain is re-pointed
  to 127.0.0.1 so that the browser treats it as same-origin.
* **Origin check** — cross-origin requests (``Origin`` present and different
  from the server's own origin) are rejected, so a foreign page cannot trigger
  state-changing calls (CSRF). No CORS headers are ever sent.
* **Session token** (desktop build) — when ``FF_API_TOKEN`` is set, every
  ``/api`` request must carry it, either in the ``X-FF-Token`` header or in the
  ``ff_token`` cookie. The desktop shell opens ``/?ff_token=…`` once; the server
  stores the token in an HttpOnly, SameSite=Strict cookie and redirects to ``/``.
  Other local programs that do not know the token cannot use the API.
"""

from __future__ import annotations

import hmac
import os
from collections.abc import Awaitable, Callable

from fastapi import Request
from fastapi.responses import JSONResponse, RedirectResponse, Response

from .errors import FFError, payload, pick_lang

LOOPBACK_HOSTS = frozenset({"127.0.0.1", "localhost", "[::1]", "::1"})
TOKEN_HEADER = "x-ff-token"
TOKEN_COOKIE = "ff_token"
TOKEN_QUERY = "ff_token"


def _host_name(host_header: str) -> str:
    host = host_header.strip().lower()
    if host.startswith("["):  # IPv6 literal with optional port: [::1]:8000
        return host.split("]")[0] + "]"
    return host.rsplit(":", 1)[0] if host.count(":") == 1 else host


def allowed_hosts() -> frozenset[str]:
    extra = {h.strip().lower() for h in os.environ.get("FF_ALLOWED_HOSTS", "").split(",") if h.strip()}
    return LOOPBACK_HOSTS | extra


def _forbidden(request: Request) -> JSONResponse:
    exc = FFError("forbidden", status=403)
    return JSONResponse(payload(exc, pick_lang(request.headers.get("accept-language"))), status_code=403)


async def guard(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    """ASGI middleware enforcing the host, origin and token rules described above."""
    host = request.headers.get("host", "")
    if _host_name(host) not in allowed_hosts():
        return _forbidden(request)
    origin = request.headers.get("origin")
    if origin and origin.rstrip("/").lower() not in (f"http://{host}".lower(), f"https://{host}".lower()):
        return _forbidden(request)

    token = os.environ.get("FF_API_TOKEN")
    if not token:
        return await call_next(request)
    path = request.url.path
    supplied = request.query_params.get(TOKEN_QUERY)
    if supplied is not None and not path.startswith("/api"):
        if not hmac.compare_digest(supplied, token):
            return _forbidden(request)
        response = RedirectResponse("/", status_code=303)
        response.set_cookie(TOKEN_COOKIE, token, httponly=True, samesite="strict", path="/")
        return response
    if path.startswith("/api"):
        given = request.headers.get(TOKEN_HEADER) or request.cookies.get(TOKEN_COOKIE) or ""
        if not hmac.compare_digest(given, token):
            return _forbidden(request)
    return await call_next(request)
