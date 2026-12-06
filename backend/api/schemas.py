"""Pydantic request schemas (validated contracts of the HTTP API).

The TypeScript mirror lives in ``frontend/src/api/types.ts``.
"""
from __future__ import annotations

from typing import Any, Literal, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator

from ..config import LIMITS

FractalId = Literal["mandelbrot", "julia", "burningship", "multibrot", "multijulia", "tricorn", "phoenix",
                    "newton", "lyapunov", "sierpinski", "carpet", "cantor", "koch", "dragon", "fern", "formula"]
Fin = dict(allow_inf_nan=False)


class Stop(BaseModel):
    model_config = ConfigDict(extra="forbid")
    pos: float = Field(ge=0, le=1, **Fin)
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")


class FractalIn(BaseModel):
    """Mathematical parameters (aliases keep the MVP contract working)."""
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    fractal: FractalId = Field("mandelbrot", validation_alias=AliasChoices("fractal", "model"))
    center_x: float = Field(-0.6, ge=-1e6, le=1e6, **Fin)
    center_y: float = Field(0.0, ge=-1e6, le=1e6, **Fin)
    span: float = Field(3.4, gt=1e-300, le=1e6, **Fin)
    rotation: float = Field(0.0, ge=-360, le=360, **Fin)
    max_iter: int = Field(250, ge=1, le=LIMITS.max_iter)
    escape_radius: float = Field(4.0, ge=2.0, le=1e6, **Fin)
    power: float = Field(3.0, ge=1.1, le=16, **Fin)
    c_re: float = Field(-0.7, ge=-1e3, le=1e3, validation_alias=AliasChoices("c_re", "c_real"), **Fin)
    c_im: float = Field(0.27015, ge=-1e3, le=1e3, validation_alias=AliasChoices("c_im", "c_imag"), **Fin)
    phoenix_re: float = Field(-0.5, ge=-10, le=10, **Fin)
    phoenix_im: float = Field(0.0, ge=-10, le=10, **Fin)
    newton_degree: int = Field(3, ge=2, le=12)
    relax_re: float = Field(1.0, ge=-4, le=4, **Fin)
    relax_im: float = Field(0.0, ge=-4, le=4, **Fin)
    depth: int = Field(8, ge=0, le=24)
    fill: bool = False
    points: int = Field(800_000, ge=1000, le=LIMITS.max_fern_points)
    seed: int = Field(1, ge=0, le=2**31 - 1)
    lyapunov_seq: str = Field("AABAB", pattern=r"^[ABab]{1,32}$")
    formula: str = Field("z^2 + c", max_length=300)
    formula_mode: Literal["mandelbrot", "julia"] = "mandelbrot"
    formula_params: dict[str, list[float]] = Field(default_factory=dict)
    smooth: bool = True
    # exact decimal centre (deep zoom / perturbation); both or neither
    center_x_hp: Optional[str] = Field(None, max_length=1100)
    center_y_hp: Optional[str] = Field(None, max_length=1100)

    @field_validator("center_x_hp", "center_y_hp")
    @classmethod
    def _hp(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        from ..core.perturb import parse_hp

        parse_hp(v)  # ValueError -> 422
        return v.strip()

    @model_validator(mode="after")
    def _hp_pair(self) -> "FractalIn":
        if (self.center_x_hp is None) != (self.center_y_hp is None):
            raise ValueError("center_x_hp и center_y_hp задаются вместе")
        return self

    @field_validator("formula_params")
    @classmethod
    def _fp(cls, v: dict[str, list[float]]) -> dict[str, list[float]]:
        if len(v) > 8:
            raise ValueError("Не более 8 параметров формулы")
        for k, val in v.items():
            if not (1 <= len(val) <= 2):
                raise ValueError(f"Параметр {k}: ожидается [re] или [re, im]")
        return v

    def params(self) -> dict[str, Any]:
        return self.model_dump()


class ColorIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    palette: str = Field("cosmic", max_length=64)
    stops: Optional[list[Stop]] = Field(None, max_length=64)
    interpolation: Literal["linear", "smooth", "step"] = "linear"
    color_mode: Literal["cyclic", "normalized", "log", "histogram"] = "cyclic"
    color_density: float = Field(1.0, ge=0.01, le=100, **Fin)
    color_offset: float = Field(0.0, ge=-10, le=10, **Fin)
    contrast: float = Field(1.0, ge=0.1, le=10, **Fin)
    invert: bool = False
    interior_color: str = Field("#070a12", pattern=r"^#[0-9a-fA-F]{6}$")

    def as_dict(self) -> dict[str, Any]:
        d = self.model_dump()
        d["stops"] = [s.model_dump() for s in self.stops] if self.stops else None
        return d


class RenderIn(FractalIn):
    """Flat render request: fractal parameters + colouring + output."""
    width: int = Field(800, ge=8, le=LIMITS.max_side)
    height: int = Field(600, ge=8, le=LIMITS.max_side)
    supersample: int = Field(1, ge=1, le=LIMITS.max_supersample)
    format: Literal["png", "jpeg", "jpg", "webp"] = "png"
    quality: int = Field(92, ge=10, le=100)
    # colouring (flat for convenience)
    palette: str = Field("cosmic", max_length=64)
    stops: Optional[list[Stop]] = Field(None, max_length=64)
    interpolation: Literal["linear", "smooth", "step"] = "linear"
    color_mode: Literal["cyclic", "normalized", "log", "histogram"] = "cyclic"
    color_density: float = Field(1.0, ge=0.01, le=100, **Fin)
    color_offset: float = Field(0.0, ge=-10, le=10, **Fin)
    contrast: float = Field(1.0, ge=0.1, le=10, **Fin)
    invert: bool = False
    interior_color: str = Field("#070a12", pattern=r"^#[0-9a-fA-F]{6}$")

    def fractal_params(self) -> dict[str, Any]:
        return {k: v for k, v in self.model_dump().items() if k in FractalIn.model_fields}

    def color_params(self) -> dict[str, Any]:
        d = {k: getattr(self, k) for k in ColorIn.model_fields}
        d["stops"] = [s.model_dump() for s in self.stops] if self.stops else None
        return d


class OrbitIn(FractalIn):
    x: float = Field(**Fin)
    y: float = Field(**Fin)
    steps: int = Field(200, ge=1, le=2000)


class FormulaIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    formula: str = Field(max_length=300)
    params: dict[str, list[float]] = Field(default_factory=dict)


class Render3DIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    shape: Literal["mandelbulb", "menger"] = "mandelbulb"
    power: float = Field(8.0, ge=2, le=16, **Fin)
    iterations: int = Field(10, ge=1, le=30)
    yaw: float = Field(30.0, ge=-720, le=720, **Fin)
    pitch: float = Field(20.0, ge=-89, le=89, **Fin)
    distance: float = Field(3.0, ge=1.2, le=12, **Fin)
    fov: float = Field(45.0, ge=10, le=120, **Fin)
    width: int = Field(480, ge=32, le=1280)
    height: int = Field(360, ge=32, le=800)
    max_steps: int = Field(160, ge=16, le=512)
    light_x: float = Field(0.6, ge=-1, le=1, **Fin)
    light_y: float = Field(0.8, ge=-1, le=1, **Fin)
    light_z: float = Field(0.4, ge=-1, le=1, **Fin)
    ambient: float = Field(0.25, ge=0, le=1, **Fin)
    palette: str = Field("gold", max_length=64)
    stops: Optional[list[Stop]] = None


class MeasureIn(FractalIn):
    width: int = Field(1024, ge=64, le=4096)
    height: int = Field(1024, ge=64, le=4096)
    target: Literal["set", "boundary", "exterior"] = "boundary"
    fit_min: Optional[int] = Field(None, ge=1, le=4096)
    fit_max: Optional[int] = Field(None, ge=1, le=4096)
    offsets: int = Field(1, ge=1, le=8)


class ResearchJobIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["resolution", "sensitivity", "compare"]
    params: dict[str, Any] = Field(default_factory=dict)
    target: Literal["set", "boundary", "exterior"] = "boundary"
    resolutions: list[int] = Field(default_factory=lambda: [128, 256, 512, 1024])
    parameter: Optional[str] = None
    values: list[float] = Field(default_factory=list)
    size: int = Field(512, ge=64, le=2048)
    items: list[dict[str, Any]] = Field(default_factory=list)
    offsets: int = Field(1, ge=1, le=8)


class CsvIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    rows: list[dict[str, Any]] = Field(max_length=100_000)
    columns: Optional[list[str]] = None
    meta: Optional[dict[str, Any]] = None
    filename: str = Field("fractalforge.csv", pattern=r"^[\w.\- ]{1,80}\.csv$")


class DiscoveryIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    base: dict[str, Any] = Field(default_factory=lambda: {"fractal": "julia", "center_x": 0, "center_y": 0,
                                                           "span": 3.2, "max_iter": 200})
    space: Optional[dict[str, list[Any]]] = None
    strategy: Literal["random", "evolution"] = "evolution"
    budget: int = Field(200, ge=4, le=3000)
    seed: int = Field(42, ge=0, le=2**31 - 1)
    weights: Optional[dict[str, float]] = None
    size: int = Field(128, ge=48, le=320)
    keep: int = Field(24, ge=1, le=60)
    color: Optional[dict[str, Any]] = None


class Keyframe(BaseModel):
    model_config = ConfigDict(extra="forbid")
    time: float = Field(ge=0, le=600, **Fin)
    params: dict[str, Any] = Field(default_factory=dict)
    color: dict[str, Any] = Field(default_factory=dict)
    easing: Literal["linear", "ease-in", "ease-out", "ease-in-out", "hold"] = "ease-in-out"


class FrameIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    keyframes: list[Keyframe] = Field(min_length=1, max_length=64)
    time: float = Field(0.0, ge=0, le=600, **Fin)
    width: int = Field(320, ge=16, le=1920)
    height: int = Field(240, ge=16, le=1080)


class AnimationJobIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    keyframes: list[Keyframe] = Field(min_length=1, max_length=64)
    duration: float = Field(4.0, ge=0.1, le=600, **Fin)
    fps: int = Field(24, ge=1, le=60)
    width: int = Field(640, ge=16, le=1920)
    height: int = Field(480, ge=16, le=1080)
    supersample: int = Field(1, ge=1, le=2)
    format: Literal["zip", "gif", "mp4"] = "zip"


class ExportIn(RenderIn):
    width: int = Field(1920, ge=8, le=LIMITS.max_side)
    height: int = Field(1080, ge=8, le=LIMITS.max_side)
