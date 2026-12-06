"""3D fractals: Mandelbulb and Menger sponge.

Mandelbulb (White–Nylander power-n formula in spherical coordinates):

    r = |v|, theta = acos(z / r), phi = atan2(y, x)
    v^n = r^n (sin(n theta) cos(n phi), sin(n theta) sin(n phi), cos(n theta))
    v_{k+1} = v_k^n + c

Distance estimate (Hart et al.):  DE = 0.5 * log(r) * r / dr,
with dr_{k+1} = n r^{n-1} dr_k + 1.

The browser renders these surfaces with a WebGL ray marcher; this module is the
reference implementation used for tests and as a CPU fallback when WebGL is not
available.  Both use the same formulas.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np

from ..errors import FFError
from .cancel import NEVER, CancelToken

SHAPES = ("mandelbulb", "menger")
#: deeper Menger levels are below the CPU renderer's resolution and only cost time
MENGER_MAX_LEVEL = 7
DEFAULT_LIGHT = (0.6, 0.8, 0.4)
BACKGROUND_RGB = (0.03, 0.04, 0.07)


def mandelbulb_de(
    p: np.ndarray, power: float = 8.0, iterations: int = 10, bailout: float = 2.0
) -> tuple[np.ndarray, np.ndarray]:
    """Distance estimate and smooth iteration value for points ``p`` (N, 3)."""
    x, y, z = p[:, 0].copy(), p[:, 1].copy(), p[:, 2].copy()
    cx, cy, cz = p[:, 0], p[:, 1], p[:, 2]
    dr = np.ones(len(p))
    r = np.sqrt(x * x + y * y + z * z)
    trap = np.full(len(p), np.inf)
    active = np.ones(len(p), dtype=bool)
    with np.errstate(all="ignore"):
        for _ in range(iterations):
            r = np.sqrt(x * x + y * y + z * z)
            active &= r <= bailout
            if not active.any():
                break
            trap = np.where(active, np.minimum(trap, r), trap)
            rs = np.where(r > 1e-12, r, 1e-12)
            theta = np.arccos(np.clip(z / rs, -1, 1)) * power
            phi = np.arctan2(y, x) * power
            dr = np.where(active, power * rs ** (power - 1) * dr + 1.0, dr)
            zr = rs**power
            nx = zr * np.sin(theta) * np.cos(phi) + cx
            ny = zr * np.sin(theta) * np.sin(phi) + cy
            nz = zr * np.cos(theta) + cz
            x = np.where(active, nx, x)
            y = np.where(active, ny, y)
            z = np.where(active, nz, z)
        r = np.sqrt(x * x + y * y + z * z)
        de = 0.5 * np.log(np.maximum(r, 1e-12)) * r / dr
    de = np.where(np.isfinite(de), de, 0.0)
    return de, np.where(np.isfinite(trap), trap, 0.0)


def menger_de(p: np.ndarray, iterations: int = 5) -> tuple[np.ndarray, np.ndarray]:
    """Exact-ish distance to the Menger sponge in the cube [-1, 1]^3."""

    def box(q, b):
        d = np.abs(q) - b
        outside = np.linalg.norm(np.maximum(d, 0.0), axis=1)
        inside = np.minimum(np.max(d, axis=1), 0.0)
        return outside + inside

    d = box(p, 1.0)
    s = 1.0
    trap = np.zeros(len(p))
    for k in range(iterations):
        a = np.mod(p * s, 2.0) - 1.0
        s *= 3.0
        r = np.abs(1.0 - 3.0 * np.abs(a))
        da = np.maximum(r[:, 0], r[:, 1])
        db = np.maximum(r[:, 1], r[:, 2])
        dc = np.maximum(r[:, 2], r[:, 0])
        c = (np.minimum(da, np.minimum(db, dc)) - 1.0) / s
        trap = np.where(c > d, k + 1, trap)
        d = np.maximum(d, c)
    return d, trap / max(1, iterations)


@dataclass
class Camera:
    """Orbit camera looking at the origin."""

    yaw: float = 30.0  # degrees around the vertical axis
    pitch: float = 20.0  # degrees above the horizon
    distance: float = 3.0
    fov: float = 45.0


def _camera_rays(cam: Camera, width: int, height: int) -> tuple[np.ndarray, np.ndarray]:
    yaw, pitch = math.radians(cam.yaw), math.radians(cam.pitch)
    eye = cam.distance * np.array([math.cos(pitch) * math.sin(yaw), math.sin(pitch), math.cos(pitch) * math.cos(yaw)])
    forward = -eye / np.linalg.norm(eye)
    right = np.cross(forward, [0.0, 1.0, 0.0])
    if np.linalg.norm(right) < 1e-9:
        right = np.array([1.0, 0.0, 0.0])
    right /= np.linalg.norm(right)
    up = np.cross(right, forward)
    t = math.tan(math.radians(cam.fov) / 2)
    xs = (np.arange(width) + 0.5) / width * 2 - 1
    ys = 1 - (np.arange(height) + 0.5) / height * 2
    xx, yy = np.meshgrid(xs * t * width / height, ys * t)
    dirs = forward[None, None, :] + xx[..., None] * right + yy[..., None] * up
    dirs /= np.linalg.norm(dirs, axis=2, keepdims=True)
    return eye, dirs.reshape(-1, 3)


def render_3d(
    shape: str = "mandelbulb",
    width: int = 320,
    height: int = 240,
    *,
    power: float = 8.0,
    iterations: int = 10,
    cam: Camera | None = None,
    max_steps: int = 160,
    epsilon: float = 1e-3,
    light_dir: tuple[float, float, float] = DEFAULT_LIGHT,
    base_rgb: tuple[float, float, float] = (0.85, 0.65, 0.35),
    palette_lut: np.ndarray | None = None,
    ambient: float = 0.25,
    token: CancelToken = NEVER,
) -> tuple[np.ndarray, dict]:
    """CPU sphere tracing of ``shape``; returns an (H, W, 3) uint8 image and stats.

    A ray stops when the distance estimate falls below ``epsilon`` (relative to
    the travelled distance) or after ``max_steps``; the step count doubles as a
    cheap ambient-occlusion term.  ``palette_lut`` colours hits by orbit trap.
    """
    if shape not in SHAPES:
        raise FFError("shape3d_unknown", shape=shape)
    cam = cam or Camera()
    eye, dirs = _camera_rays(cam, width, height)
    n = len(dirs)

    def de(points: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        if shape == "mandelbulb":
            return mandelbulb_de(points, power, iterations)
        return menger_de(points, max(1, min(MENGER_MAX_LEVEL, iterations)))

    t = np.zeros(n)
    hit = np.zeros(n, dtype=bool)
    steps_taken = np.zeros(n)
    trap = np.zeros(n)
    active = np.arange(n)
    far = cam.distance + 3.0
    for step in range(max_steps):
        if active.size == 0:
            break
        pts = eye + dirs[active] * t[active, None]
        d, tr = de(pts)
        h = d < epsilon * np.maximum(t[active], 1.0)
        hit[active[h]] = True
        trap[active[h]] = tr[h]
        steps_taken[active] += 1
        t[active] += np.maximum(d, epsilon * 0.5)
        gone = t[active] > far
        active = active[~(h | gone)]
        if step % 8 == 0:
            token.check()
            token.progress(step / max_steps)

    img = np.empty((n, 3))
    img[:] = BACKGROUND_RGB
    if hit.any():
        hp = eye + dirs[hit] * t[hit, None]
        e = 1e-3 * np.maximum(t[hit], 1.0)[:, None]
        ex = np.array([1.0, 0, 0])
        ey = np.array([0, 1.0, 0])
        ez = np.array([0, 0, 1.0])
        nx = de(hp + e * ex)[0] - de(hp - e * ex)[0]
        ny = de(hp + e * ey)[0] - de(hp - e * ey)[0]
        nz = de(hp + e * ez)[0] - de(hp - e * ez)[0]
        normal = np.stack([nx, ny, nz], axis=1)
        normal /= np.maximum(np.linalg.norm(normal, axis=1, keepdims=True), 1e-12)
        L = np.asarray(light_dir, dtype=float)
        if not np.linalg.norm(L) > 1e-12:  # a zero (or NaN) light vector would make every pixel NaN
            L = np.asarray(DEFAULT_LIGHT, dtype=float)
        L /= np.linalg.norm(L)
        diff = np.clip(normal @ L, 0, 1)
        ao = 1.0 - np.clip(steps_taken[hit] / max_steps, 0, 1) ** 0.6
        if palette_lut is not None:
            tt = np.clip(trap[hit] / (np.max(trap[hit]) + 1e-9), 0, 1)
            col = palette_lut[(tt * (len(palette_lut) - 1)).astype(int)] / 255.0
        else:
            col = np.tile(np.asarray(base_rgb), (hit.sum(), 1))
        shade = (ambient + (1 - ambient) * diff)[:, None] * ao[:, None]
        img[hit] = np.clip(col * shade, 0, 1)
    out = (img.reshape(height, width, 3) * 255).astype(np.uint8)
    return out, {"hit_fraction": float(hit.mean()), "max_steps": max_steps}
