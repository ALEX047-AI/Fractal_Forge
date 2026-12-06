/**
 * Orbit camera math for the 3D Studio.
 *
 * Convention (identical to backend/core/mandelbulb.py `_camera_rays`):
 *   yaw   — degrees around the vertical (Y) axis,
 *   pitch — degrees above the horizon,
 *   eye   = distance * (cos p · sin y, sin p, cos p · cos y), looking at the origin;
 *   forward = -eye/|eye|, right = forward × (0,1,0), up = right × forward.
 * A pixel ray is  forward + x·tan(fov/2)·aspect·right + y·tan(fov/2)·up  (x, y ∈ [-1, 1], y up).
 */
export type Vec3 = [number, number, number];

export interface CameraState {
  yaw: number;
  pitch: number;
  distance: number;
  fov: number;
}

export const CAMERA_LIMITS = {
  pitchMin: -89,
  pitchMax: 89,
  distanceMin: 1.2,
  distanceMax: 12,
  fovMin: 10,
  fovMax: 120
} as const;

const rad = (d: number) => (d * Math.PI) / 180;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export function normalize(a: Vec3): Vec3 {
  const l = length(a);
  return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
}

/** Wrap an angle in degrees to (-180, 180]. */
export function wrapDeg(a: number): number {
  let x = ((((a + 180) % 360) + 360) % 360) - 180;
  if (x === -180) x = 180;
  return x;
}

export function eyePosition(c: CameraState): Vec3 {
  const y = rad(c.yaw);
  const p = rad(c.pitch);
  return [c.distance * Math.cos(p) * Math.sin(y), c.distance * Math.sin(p), c.distance * Math.cos(p) * Math.cos(y)];
}

export interface CameraBasis {
  eye: Vec3;
  forward: Vec3;
  right: Vec3;
  up: Vec3;
  tanHalfFov: number;
}

export function cameraBasis(c: CameraState): CameraBasis {
  const eye = eyePosition(c);
  const forward = normalize([-eye[0], -eye[1], -eye[2]]);
  let right = cross(forward, [0, 1, 0]);
  if (length(right) < 1e-9) right = [1, 0, 0];
  right = normalize(right);
  const up = cross(right, forward);
  return { eye, forward, right, up, tanHalfFov: Math.tan(rad(c.fov) / 2) };
}

/** Ray direction for normalised screen coordinates (x, y ∈ [-1, 1], y pointing up). */
export function rayDirection(b: CameraBasis, x: number, y: number, aspect: number): Vec3 {
  const d: Vec3 = [
    b.forward[0] + x * b.tanHalfFov * aspect * b.right[0] + y * b.tanHalfFov * b.up[0],
    b.forward[1] + x * b.tanHalfFov * aspect * b.right[1] + y * b.tanHalfFov * b.up[1],
    b.forward[2] + x * b.tanHalfFov * aspect * b.right[2] + y * b.tanHalfFov * b.up[2]
  ];
  return normalize(d);
}

/** Orbit by a pointer drag of (dx, dy) pixels relative to the camera at drag start. */
export function orbit(start: CameraState, dx: number, dy: number, sensitivity = 0.35): CameraState {
  return {
    ...start,
    yaw: wrapDeg(start.yaw - dx * sensitivity),
    pitch: clamp(start.pitch + dy * sensitivity, CAMERA_LIMITS.pitchMin, CAMERA_LIMITS.pitchMax)
  };
}

/** Dolly with the mouse wheel: exponential, so each notch is a constant ratio. */
export function dolly(c: CameraState, deltaY: number): CameraState {
  const distance = clamp(c.distance * Math.exp(deltaY * 0.0012), CAMERA_LIMITS.distanceMin, CAMERA_LIMITS.distanceMax);
  return { ...c, distance: +distance.toFixed(4) };
}

export function clampCamera(c: CameraState): CameraState {
  return {
    yaw: wrapDeg(Number.isFinite(c.yaw) ? c.yaw : 30),
    pitch: clamp(Number.isFinite(c.pitch) ? c.pitch : 20, CAMERA_LIMITS.pitchMin, CAMERA_LIMITS.pitchMax),
    distance: clamp(Number.isFinite(c.distance) ? c.distance : 3, CAMERA_LIMITS.distanceMin, CAMERA_LIMITS.distanceMax),
    fov: clamp(Number.isFinite(c.fov) ? c.fov : 45, CAMERA_LIMITS.fovMin, CAMERA_LIMITS.fovMax)
  };
}

/** Unit light direction from azimuth/elevation (degrees), same convention as the camera. */
export function lightDirection(azimuth: number, elevation: number): Vec3 {
  const a = rad(azimuth);
  const e = rad(elevation);
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/** Project a world-space axis onto the screen for the orientation gizmo (y down, like SVG). */
export function projectAxis(b: CameraBasis, v: Vec3): { x: number; y: number; depth: number } {
  return { x: dot(v, b.right), y: -dot(v, b.up), depth: dot(v, b.forward) };
}
