"""Standalone server entry point used by the desktop shell and the packaged build.

    python -m backend.server [--host 127.0.0.1] [--port 0] [--parent-pid PID]

* ``--port 0`` lets the operating system pick a free port; the chosen port is
  announced on stdout as one JSON line ``{"event": "ready", "port": N, ...}``
  once the server accepts connections, so the parent never has to guess or poll.
* ``--parent-pid`` makes the server exit when that process disappears. This
  covers a crashed or force-killed desktop shell, which otherwise would leave an
  orphaned server holding the port.
* The session token is read from the ``FF_API_TOKEN`` environment variable, not
  from the command line, because command lines are visible to other users of
  the machine.

Logs go to ``config.logs_dir()/server.log`` (rotated) as well as stderr.
"""

from __future__ import annotations

import argparse
import json
import logging
import logging.handlers
import os
import socket
import sys
import threading
import time
from typing import Any

import uvicorn

from . import __version__
from .config import logs_dir

PARENT_POLL_S = 1.0


def _setup_logging() -> logging.Logger:
    log = logging.getLogger("fractalforge")
    log.setLevel(logging.INFO)
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    file_handler = logging.handlers.RotatingFileHandler(
        logs_dir() / "server.log", maxBytes=2_000_000, backupCount=3, encoding="utf-8"
    )
    file_handler.setFormatter(fmt)
    log.addHandler(file_handler)
    if sys.stderr is not None:  # windowed builds have no console streams
        stream = logging.StreamHandler()
        stream.setFormatter(fmt)
        log.addHandler(stream)
    return log


def _process_alive(pid: int) -> bool:
    if sys.platform == "win32":
        import ctypes  # noqa: PLC0415  # Windows-only API

        synchronize, wait_timeout = 0x00100000, 0x00000102
        kernel32 = ctypes.windll.kernel32
        handle = kernel32.OpenProcess(synchronize, False, pid)
        if not handle:
            return False
        try:
            return kernel32.WaitForSingleObject(handle, 0) == wait_timeout
        finally:
            kernel32.CloseHandle(handle)
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:  # exists but owned by someone else
        return True
    return True


def _watch_parent(pid: int, holder: dict[str, uvicorn.Server], log: logging.Logger) -> None:
    """Stop when the parent disappears; started before the heavy imports so a
    shell killed during start-up does not leave a server loading in the background."""
    while True:
        server = holder.get("server")
        if server is not None and server.should_exit:
            return
        if not _process_alive(pid):
            log.warning("parent process %s is gone, shutting down", pid)
            if server is None or not server.started:
                os._exit(0)  # still importing: nothing to shut down gracefully
            server.should_exit = True
            return
        time.sleep(PARENT_POLL_S)


class _AnnouncingServer(uvicorn.Server):
    """Prints the ready line after the socket is bound and the app has started."""

    def __init__(self, config: uvicorn.Config, sock: socket.socket) -> None:
        super().__init__(config)
        self._sock = sock

    async def startup(self, sockets: list[socket.socket] | None = None) -> None:
        await super().startup(sockets=sockets)
        if self.started:
            host, port = self._sock.getsockname()[:2]
            _announce({"event": "ready", "host": host, "port": port, "version": __version__, "pid": os.getpid()})


def _announce(message: dict[str, Any]) -> None:
    if sys.stdout is not None:
        sys.stdout.write(json.dumps(message) + "\n")
        sys.stdout.flush()


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="fractalforge-server", description="FractalForge local server")
    ap.add_argument("--host", default="127.0.0.1", help="bind address (loopback by default)")
    ap.add_argument("--port", type=int, default=0, help="0 = pick a free port")
    ap.add_argument("--parent-pid", type=int, default=0)
    ap.add_argument("--version", action="version", version=__version__)
    args = ap.parse_args(argv)

    log = _setup_logging()
    # Binding the socket ourselves and handing it to uvicorn avoids the race of
    # "find a free port, close it, let uvicorn re-open it".
    family = socket.AF_INET6 if ":" in args.host else socket.AF_INET
    sock = socket.socket(family, socket.SOCK_STREAM)
    if sys.platform != "win32":  # on Windows SO_REUSEADDR would let another process steal the port
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind((args.host, args.port))

    holder: dict[str, uvicorn.Server] = {}
    if args.parent_pid:
        threading.Thread(
            target=_watch_parent, args=(args.parent_pid, holder, log), daemon=True, name="ff-parent-watch"
        ).start()

    from .main import app  # noqa: PLC0415  # import after logging is configured

    config = uvicorn.Config(app, log_config=None, access_log=False, lifespan="on")
    server = _AnnouncingServer(config, sock)
    holder["server"] = server
    log.info(
        "FractalForge %s starting on %s:%s (token %s)",
        __version__,
        *sock.getsockname()[:2],
        "required" if os.environ.get("FF_API_TOKEN") else "not set",
    )
    try:
        server.run(sockets=[sock])
    finally:
        log.info("server stopped")
    return 0


if __name__ == "__main__":
    sys.exit(main())
