/** 3D Studio settings: defaults, sanitising of persisted data, presets. */
import { clamp, clampCamera } from './camera';

export type Shape3D = 'mandelbulb' | 'menger';
export type ColorSource = 'palette' | 'custom';

export interface Studio3DSettings {
  shape: Shape3D;
  power: number; // Mandelbulb power n (2–16)
  iterations: number; // Mandelbulb iterations (1–30)
  mengerLevel: number; // Menger sponge recursion depth (1–7)
  bailout: number; // Mandelbulb escape radius
  yaw: number;
  pitch: number;
  distance: number;
  fov: number;
  maxSteps: number; // ray-marching steps (16–512)
  epsilon: number; // surface threshold, relative to max(t, 1)
  renderScale: number; // 0.25–1 of the device-pixel resolution when idle
  adaptive: boolean; // lower resolution automatically while interacting
  lightAzimuth: number; // degrees
  lightElevation: number; // degrees
  ambient: number;
  diffuse: number;
  specular: number;
  ao: boolean;
  aoStrength: number;
  shadows: boolean;
  shadowSoftness: number; // k of the soft-shadow estimate (larger = harder)
  colorSource: ColorSource;
  colorA: string;
  colorB: string;
  colorScale: number;
  colorOffset: number;
  background: string;
  glow: number;
  glowColor: string;
}

export const DEFAULT_3D: Studio3DSettings = {
  shape: 'mandelbulb',
  power: 8,
  iterations: 10,
  mengerLevel: 4,
  bailout: 2,
  yaw: 30,
  pitch: 20,
  distance: 3,
  fov: 45,
  maxSteps: 160,
  epsilon: 0.001,
  renderScale: 1,
  adaptive: true,
  lightAzimuth: 37,
  lightElevation: 53,
  ambient: 0.25,
  diffuse: 0.75,
  specular: 0.35,
  ao: true,
  aoStrength: 1,
  shadows: false,
  shadowSoftness: 12,
  colorSource: 'palette',
  colorA: '#1f8a8a',
  colorB: '#e8b04a',
  colorScale: 1,
  colorOffset: 0,
  background: '#05070c',
  glow: 0.35,
  glowColor: '#2bd4d4'
};

export const LIMITS_3D = {
  power: [2, 16],
  iterations: [1, 30],
  mengerLevel: [1, 7],
  bailout: [1.5, 8],
  maxSteps: [16, 512],
  epsilon: [0.0001, 0.01],
  renderScale: [0.25, 1],
  lightElevation: [-89, 89],
  ambient: [0, 1],
  diffuse: [0, 2],
  specular: [0, 2],
  aoStrength: [0, 1],
  shadowSoftness: [2, 64],
  colorScale: [0.1, 4],
  colorOffset: [-1, 1],
  glow: [0, 2]
} as const;

const HEX = /^#[0-9a-fA-F]{6}$/;

function num(v: unknown, def: number, [lo, hi]: readonly [number, number], integer = false): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : def;
  const c = clamp(n, lo, hi);
  return integer ? Math.round(c) : c;
}

/** Build valid settings from anything persisted in the project file (unknown keys are dropped). */
export function sanitize3D(raw: Record<string, unknown> | null | undefined): Studio3DSettings {
  const r = raw || {};
  const d = DEFAULT_3D;
  const L = LIMITS_3D;
  const hex = (v: unknown, def: string) => (typeof v === 'string' && HEX.test(v) ? v : def);
  const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
  const cam = clampCamera({
    yaw: typeof r.yaw === 'number' ? r.yaw : d.yaw,
    pitch: typeof r.pitch === 'number' ? r.pitch : d.pitch,
    distance: typeof r.distance === 'number' ? r.distance : d.distance,
    fov: typeof r.fov === 'number' ? r.fov : d.fov
  });
  return {
    shape: r.shape === 'menger' ? 'menger' : 'mandelbulb',
    power: num(r.power, d.power, L.power),
    iterations: num(r.iterations, d.iterations, L.iterations, true),
    mengerLevel: num(r.mengerLevel, d.mengerLevel, L.mengerLevel, true),
    bailout: num(r.bailout, d.bailout, L.bailout),
    ...cam,
    maxSteps: num(r.maxSteps, d.maxSteps, L.maxSteps, true),
    epsilon: num(r.epsilon, d.epsilon, L.epsilon),
    renderScale: num(r.renderScale, d.renderScale, L.renderScale),
    adaptive: bool(r.adaptive, d.adaptive),
    lightAzimuth: num(r.lightAzimuth, d.lightAzimuth, [-360, 360]),
    lightElevation: num(r.lightElevation, d.lightElevation, L.lightElevation),
    ambient: num(r.ambient, d.ambient, L.ambient),
    diffuse: num(r.diffuse, d.diffuse, L.diffuse),
    specular: num(r.specular, d.specular, L.specular),
    ao: bool(r.ao, d.ao),
    aoStrength: num(r.aoStrength, d.aoStrength, L.aoStrength),
    shadows: bool(r.shadows, d.shadows),
    shadowSoftness: num(r.shadowSoftness, d.shadowSoftness, L.shadowSoftness),
    colorSource: r.colorSource === 'custom' ? 'custom' : 'palette',
    colorA: hex(r.colorA, d.colorA),
    colorB: hex(r.colorB, d.colorB),
    colorScale: num(r.colorScale, d.colorScale, L.colorScale),
    colorOffset: num(r.colorOffset, d.colorOffset, L.colorOffset),
    background: hex(r.background, d.background),
    glow: num(r.glow, d.glow, L.glow),
    glowColor: hex(r.glowColor, d.glowColor)
  };
}

export interface Preset3D {
  id: string;
  labelKey: string;
  patch: Partial<Studio3DSettings>;
}

/** Presets change the object and camera; lighting and colour stay as the user set them. */
export const PRESETS_3D: Preset3D[] = [
  {
    id: 'classic8',
    labelKey: 's3d.preset.classic8',
    patch: { shape: 'mandelbulb', power: 8, iterations: 10, bailout: 2, yaw: 30, pitch: 20, distance: 3, fov: 45 }
  },
  {
    id: 'p4',
    labelKey: 's3d.preset.p4',
    patch: { shape: 'mandelbulb', power: 4, iterations: 10, bailout: 2, yaw: 40, pitch: 25, distance: 3.2, fov: 45 }
  },
  {
    id: 'p2',
    labelKey: 's3d.preset.p2',
    patch: { shape: 'mandelbulb', power: 2, iterations: 14, bailout: 2, yaw: 90, pitch: 15, distance: 3.6, fov: 45 }
  },
  {
    id: 'p12',
    labelKey: 's3d.preset.p12',
    patch: { shape: 'mandelbulb', power: 12, iterations: 8, bailout: 2, yaw: 20, pitch: 35, distance: 2.8, fov: 45 }
  },
  {
    id: 'closeup',
    labelKey: 's3d.preset.closeup',
    patch: {
      shape: 'mandelbulb',
      power: 8,
      iterations: 12,
      bailout: 2,
      yaw: 12,
      pitch: 8,
      distance: 1.55,
      fov: 40,
      maxSteps: 240
    }
  },
  {
    id: 'menger4',
    labelKey: 's3d.preset.menger4',
    patch: { shape: 'menger', mengerLevel: 4, yaw: 35, pitch: 28, distance: 3.6, fov: 45 }
  },
  {
    id: 'mengerInside',
    labelKey: 's3d.preset.mengerClose',
    patch: { shape: 'menger', mengerLevel: 5, yaw: 45, pitch: 35.26, distance: 2.1, fov: 50, maxSteps: 240 }
  }
];

export function defaultCameraFor(shape: Shape3D): Pick<Studio3DSettings, 'yaw' | 'pitch' | 'distance' | 'fov'> {
  return shape === 'menger'
    ? { yaw: 35, pitch: 28, distance: 3.6, fov: 45 }
    : { yaw: 30, pitch: 20, distance: 3, fov: 45 };
}
