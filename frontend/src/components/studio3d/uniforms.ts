/**
 * Pure packing of Studio settings into shader uniforms and into the server
 * CPU-renderer request. No WebGL here, so everything is unit-testable.
 */
import type { Stop } from '../../api/types';
import { hexToRgb, samplePalette, sortStops } from '../../lib/palettes';
import { cameraBasis, clamp, lightDirection, type Vec3 } from './camera';
import type { Studio3DSettings } from './settings';

export const MAX_STOPS = 8;

export type UniformValue =
  | { type: '1f'; value: number }
  | { type: '1i'; value: number }
  | { type: '3f'; value: Vec3 }
  | { type: '1fv'; value: Float32Array }
  | { type: '3fv'; value: Float32Array };

export type UniformSet = Record<string, UniformValue>;

export function hexToVec3(hex: string): Vec3 {
  const [r, g, b] = hexToRgb(hex);
  return [r / 255, g / 255, b / 255];
}

export interface PackedStops {
  positions: Float32Array; // MAX_STOPS, ascending, padded with 1.0
  colors: Float32Array; // MAX_STOPS * 3, linear 0..1, padded with the last colour
  count: number; // real stops used
}

/**
 * Pack a palette into exactly MAX_STOPS (position, colour) pairs.
 * Fewer stops are padded with the last colour at position 1; more stops are
 * resampled uniformly with the same piecewise-linear interpolation as the UI.
 */
export function packStops(stops: Stop[]): PackedStops {
  const valid = sortStops(stops.filter((s) => Number.isFinite(s.pos) && /^#[0-9a-fA-F]{6}$/.test(s.color)));
  const src: { pos: number; rgb: Vec3 }[] = [];
  if (valid.length === 0) {
    src.push({ pos: 0, rgb: [0, 0, 0] }, { pos: 1, rgb: [1, 1, 1] });
  } else if (valid.length <= MAX_STOPS) {
    for (const s of valid) src.push({ pos: clamp(s.pos, 0, 1), rgb: hexToVec3(s.color) });
  } else {
    for (let i = 0; i < MAX_STOPS; i += 1) {
      const pos = i / (MAX_STOPS - 1);
      const [r, g, b] = samplePalette(valid, pos);
      src.push({ pos, rgb: [r / 255, g / 255, b / 255] });
    }
  }
  const positions = new Float32Array(MAX_STOPS);
  const colors = new Float32Array(MAX_STOPS * 3);
  const last = src[src.length - 1];
  for (let i = 0; i < MAX_STOPS; i += 1) {
    const s = i < src.length ? src[i] : { pos: 1, rgb: last.rgb };
    positions[i] = i < src.length ? s.pos : Math.max(1, last.pos);
    colors.set(s.rgb, i * 3);
  }
  return { positions, colors, count: Math.min(src.length, MAX_STOPS) };
}

/** Radius of a sphere that encloses the object (used to skip empty space). */
export function boundingRadius(s: Pick<Studio3DSettings, 'shape' | 'power'>): number {
  if (s.shape === 'menger') return Math.sqrt(3) + 0.02;
  return s.power < 3 ? 2.2 : 1.6;
}

export function buildUniforms(s: Studio3DSettings, stops: Stop[]): UniformSet {
  const b = cameraBasis(s);
  const packed = packStops(
    s.colorSource === 'custom'
      ? [
          { pos: 0, color: s.colorA },
          { pos: 1, color: s.colorB }
        ]
      : stops
  );
  return {
    uEye: { type: '3f', value: b.eye },
    uFwd: { type: '3f', value: b.forward },
    uRight: { type: '3f', value: b.right },
    uUp: { type: '3f', value: b.up },
    uTanHalf: { type: '1f', value: b.tanHalfFov },
    uShape: { type: '1i', value: s.shape === 'menger' ? 1 : 0 },
    uPower: { type: '1f', value: clamp(s.power, 2, 16) },
    uIter: {
      type: '1i',
      value: s.shape === 'menger' ? clamp(Math.round(s.mengerLevel), 1, 7) : clamp(Math.round(s.iterations), 1, 30)
    },
    uBail: { type: '1f', value: s.bailout },
    uMaxSteps: { type: '1i', value: clamp(Math.round(s.maxSteps), 16, 512) },
    uEps: { type: '1f', value: s.epsilon },
    uBound: { type: '1f', value: boundingRadius(s) },
    uLight: { type: '3f', value: lightDirection(s.lightAzimuth, s.lightElevation) },
    uAmbient: { type: '1f', value: s.ambient },
    uDiffuse: { type: '1f', value: s.diffuse },
    uSpecular: { type: '1f', value: s.specular },
    uAO: { type: '1f', value: s.ao ? s.aoStrength : 0 },
    uShadows: { type: '1f', value: s.shadows ? 1 : 0 },
    uShadowK: { type: '1f', value: s.shadowSoftness },
    uStopPos: { type: '1fv', value: packed.positions },
    uStopCol: { type: '3fv', value: packed.colors },
    uColScale: { type: '1f', value: s.colorScale },
    uColOffset: { type: '1f', value: s.colorOffset },
    uBg: { type: '3f', value: hexToVec3(s.background) },
    uGlow: { type: '1f', value: s.glow },
    uGlowCol: { type: '3f', value: hexToVec3(s.glowColor) }
  };
}

/** Canvas backing-store size for a CSS box, device-pixel ratio and render scale (capped pixel budget). */
export function canvasSize(
  cssW: number,
  cssH: number,
  dpr: number,
  scale: number,
  maxPixels = 2_400_000
): { width: number; height: number } {
  const k = Math.min(Math.max(dpr, 1), 2) * clamp(scale, 0.1, 1);
  let w = Math.max(1, Math.round(cssW * k));
  let h = Math.max(1, Math.round(cssH * k));
  if (w * h > maxPixels) {
    const f = Math.sqrt(maxPixels / (w * h));
    w = Math.max(1, Math.floor(w * f));
    h = Math.max(1, Math.floor(h * f));
  }
  return { width: w, height: h };
}

/** Next adaptive scale while interacting: aim at `targetMs` per frame. */
export function adaptScale(current: number, frameMs: number, maxScale: number, targetMs = 33, minScale = 0.25): number {
  if (!(frameMs > 0)) return clamp(current, minScale, maxScale);
  const next = current * Math.sqrt(targetMs / frameMs);
  return +clamp(next, minScale, maxScale).toFixed(3);
}

// ------------------------------------------------------------------ server CPU renderer

export const CPU_LIMITS = { maxWidth: 1280, maxHeight: 800, minSide: 32 } as const;

/** Fit an aspect ratio into the CPU renderer limits with the requested width. */
export function fitCpuSize(aspect: number, width: number): { width: number; height: number } {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3;
  let w = clamp(Math.round(width), CPU_LIMITS.minSide, CPU_LIMITS.maxWidth);
  let h = Math.round(w / a);
  if (h > CPU_LIMITS.maxHeight) {
    h = CPU_LIMITS.maxHeight;
    w = Math.round(h * a);
  }
  return {
    width: clamp(w, CPU_LIMITS.minSide, CPU_LIMITS.maxWidth),
    height: clamp(h, CPU_LIMITS.minSide, CPU_LIMITS.maxHeight)
  };
}

export interface Render3DRequest {
  shape: 'mandelbulb' | 'menger';
  power: number;
  iterations: number;
  yaw: number;
  pitch: number;
  distance: number;
  fov: number;
  width: number;
  height: number;
  max_steps: number;
  light_x: number;
  light_y: number;
  light_z: number;
  ambient: number;
  palette: string;
  stops: Stop[] | null;
}

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

/** Body for POST /api/render3d (schemas.Render3DIn) with the same scene as the GPU view. */
export function buildCpuRequest(
  s: Studio3DSettings,
  paletteId: string,
  stops: Stop[],
  width: number,
  height: number
): Render3DRequest {
  const l = lightDirection(s.lightAzimuth, s.lightElevation);
  const useStops =
    s.colorSource === 'custom'
      ? [
          { pos: 0, color: s.colorA },
          { pos: 1, color: s.colorB }
        ]
      : sortStops(stops)
          .filter((x) => Number.isFinite(x.pos) && /^#[0-9a-fA-F]{6}$/.test(x.color))
          .map((x) => ({ pos: clamp(x.pos, 0, 1), color: x.color }));
  return {
    shape: s.shape,
    power: clamp(s.power, 2, 16),
    iterations: s.shape === 'menger' ? clamp(Math.round(s.mengerLevel), 1, 7) : clamp(Math.round(s.iterations), 1, 30),
    yaw: clamp(s.yaw, -720, 720),
    pitch: clamp(s.pitch, -89, 89),
    distance: clamp(s.distance, 1.2, 12),
    fov: clamp(s.fov, 10, 120),
    width: clamp(Math.round(width), CPU_LIMITS.minSide, CPU_LIMITS.maxWidth),
    height: clamp(Math.round(height), CPU_LIMITS.minSide, CPU_LIMITS.maxHeight),
    max_steps: clamp(Math.round(s.maxSteps), 16, 512),
    light_x: r6(clamp(l[0], -1, 1)),
    light_y: r6(clamp(l[1], -1, 1)),
    light_z: r6(clamp(l[2], -1, 1)),
    ambient: clamp(s.ambient, 0, 1),
    palette: (paletteId || 'gold').slice(0, 64),
    stops: useStops.length >= 2 ? useStops : null
  };
}
