"""Message catalogue: ``code -> (ru, en)`` templates with ``str.format`` placeholders.

The catalogue is split by area so that independent modules can add codes
without touching each other's files; codes must be unique across all parts.
"""

from __future__ import annotations

from .common import MESSAGES as _COMMON
from .core import MESSAGES as _CORE
from .science import MESSAGES as _SCIENCE

CATALOG: dict[str, tuple[str, str]] = {}
for _part in (_COMMON, _CORE, _SCIENCE):
    _dup = CATALOG.keys() & _part.keys()
    if _dup:
        raise RuntimeError(f"duplicate message codes: {sorted(_dup)}")
    CATALOG.update(_part)
