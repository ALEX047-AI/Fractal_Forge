"""Cooperative cancellation for long computations."""
from __future__ import annotations

import threading
import time
from typing import Callable, Optional


class Cancelled(Exception):
    """Raised inside a computation when its token was cancelled or timed out."""


class CancelToken:
    """Thread-safe cancellation flag with an optional deadline and progress hook."""

    def __init__(self, timeout_s: Optional[float] = None,
                 on_progress: Optional[Callable[[float], None]] = None) -> None:
        self._event = threading.Event()
        self._deadline = time.monotonic() + timeout_s if timeout_s else None
        self.reason = ""
        self.on_progress = on_progress

    def cancel(self, reason: str = "cancelled") -> None:
        self.reason = reason
        self._event.set()

    @property
    def cancelled(self) -> bool:
        if self._event.is_set():
            return True
        if self._deadline is not None and time.monotonic() > self._deadline:
            self.reason = "timeout"
            self._event.set()
            return True
        return False

    def check(self) -> None:
        if self.cancelled:
            raise Cancelled(self.reason or "cancelled")

    def child(self) -> "CancelToken":
        """Token sharing cancellation/deadline with this one but not its progress hook.

        Used for nested computations inside a job so that their per-band progress does
        not overwrite the job-level progress.
        """
        c = CancelToken()
        if self is NEVER:  # never share the global sentinel's flag
            return c
        c._event = self._event
        c._deadline = self._deadline
        return c

    def progress(self, value: float) -> None:
        if self.on_progress is not None:
            self.on_progress(max(0.0, min(1.0, float(value))))


NEVER = CancelToken()
