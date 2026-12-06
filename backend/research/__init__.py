"""Research Engine: box-counting, reference validation and experiments."""

from .boxcount import box_count_dimension, box_counting, count_boxes
from .experiments import compare, measure_fractal, measure_image, resolution_study, sensitivity, to_csv
from .references import REFERENCES, run_validation

__all__ = [
    "REFERENCES",
    "box_count_dimension",
    "box_counting",
    "compare",
    "count_boxes",
    "measure_fractal",
    "measure_image",
    "resolution_study",
    "run_validation",
    "sensitivity",
    "to_csv",
]
