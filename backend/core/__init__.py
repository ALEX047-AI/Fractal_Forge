"""Fractal Computation Engine (UI-independent)."""

from .cancel import Cancelled, CancelToken
from .compute import FractalParams, compute_field
from .field import Field
from .viewport import Viewport

__all__ = ["CancelToken", "Cancelled", "Field", "FractalParams", "Viewport", "compute_field"]
