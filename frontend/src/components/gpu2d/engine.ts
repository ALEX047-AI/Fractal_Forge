/**
 * Pure decision logic and uniform construction for the browser GPU renderer
 * (no WebGL here, so it is unit-tested in jsdom).
 */
import type { ColorParams, FractalId, FractalParams } from '../../api/types';

export type ComputeMode = 'auto' | 'cpu' | 'gpu';
export const COMPUTE_MODES: ComputeMode[] = ['auto', 'cpu', 'gpu'];

export const GPU_FAMILIES: FractalId[] = [
  'mandelbrot',
  'julia',
  'burningship',
  'multibrot',
  'multijulia',
  'tricorn',
  'phoenix'
];
export const FAMILY_CODE: Record<string, number> = {
  mandelbrot: 0,
  julia: 1,
  burningship: 2,
  multibrot: 3,
  multijulia: 4,
  tricorn: 5,
  phoenix: 6
};

/**
 * float32 resolves the pixel grid only while pixel / (|centre| + span) is well
 * above its epsilon (1.19e-7). Below this ratio Auto switches to the server.
 */
export const GPU_PRECISION_RATIO = 1e-6;

export type CpuReason = 'mode' | 'family' | 'histogram' | 'precision' | 'deep' | 'nowebgl' | 'failed';

export interface EngineChoice {
  engine: 'gpu' | 'cpu';
  /** why the CPU is used (absent when the user chose CPU or GPU runs) */
  reason?: CpuReason;
  /** GPU forced although float32 is not sufficient (shown as a warning) */
  lowPrecision?: boolean;
}

export interface GpuCaps {
  webgl: boolean;
  failed?: boolean;
}

export function gpuPrecisionRatio(p: Pick<FractalParams, 'center_x' | 'center_y' | 'span'>, width: number): number {
  const pixel = p.span / Math.max(1, width);
  return pixel / (Math.hypot(p.center_x, p.center_y) + p.span);
}

export function gpuPrecisionOk(p: Pick<FractalParams, 'center_x' | 'center_y' | 'span'>, width: number): boolean {
  return gpuPrecisionRatio(p, width) > GPU_PRECISION_RATIO;
}

export function isDeep(p: Partial<Pick<FractalParams, 'center_x_hp' | 'center_y_hp'>>): boolean {
  return Boolean(p.center_x_hp && p.center_y_hp);
}

/** Which engine renders this view. */
export function chooseEngine(
  mode: ComputeMode,
  p: FractalParams,
  c: ColorParams,
  width: number,
  caps: GpuCaps
): EngineChoice {
  if (mode === 'cpu') return { engine: 'cpu', reason: 'mode' };
  if (!GPU_FAMILIES.includes(p.fractal)) return { engine: 'cpu', reason: 'family' };
  if (c.color_mode === 'histogram') return { engine: 'cpu', reason: 'histogram' };
  if (caps.failed) return { engine: 'cpu', reason: 'failed' };
  if (!caps.webgl) return { engine: 'cpu', reason: 'nowebgl' };
  if (isDeep(p)) return { engine: 'cpu', reason: 'deep' };
  const ok = gpuPrecisionOk(p, width * 1);
  if (!ok) return mode === 'gpu' ? { engine: 'gpu', lowPrecision: true } : { engine: 'cpu', reason: 'precision' };
  return { engine: 'gpu' };
}

export type UniformValue =
  | { type: '1f'; value: number }
  | { type: '1i'; value: number }
  | { type: '2f'; value: [number, number] }
  | { type: '3f'; value: [number, number, number] };
export type Uniforms2D = Record<string, UniformValue>;

const hexRgb = (h: string): [number, number, number] => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || '');
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [7, 10, 18];
};

/** Effective map degree and integer power exactly as compute.py / jit.escape_jit choose them. */
export function effectivePower(p: Pick<FractalParams, 'fractal' | 'power'>): { power: number; ipow: number } {
  const power = p.fractal === 'multibrot' || p.fractal === 'multijulia' ? p.power : 2;
  const ipow = Number.isInteger(power) && power >= 1 && power <= 16 ? power : 0;
  return { power, ipow };
}

export function buildUniforms(
  p: FractalParams,
  c: ColorParams,
  width: number,
  height: number,
  supersample: number,
  lutSize: number,
  out: 0 | 1 = 0
): Uniforms2D {
  const ss = Math.max(1, Math.min(3, Math.round(supersample)));
  const { power, ipow } = effectivePower(p);
  const a = ((p.rotation || 0) * Math.PI) / 180;
  const mode = c.color_mode === 'normalized' ? 1 : c.color_mode === 'log' ? 2 : 0;
  return {
    uRes: { type: '2f', value: [width, height] },
    uCenter: { type: '2f', value: [p.center_x, p.center_y] },
    uPix: { type: '1f', value: p.span / (width * ss) },
    uRot: { type: '2f', value: p.rotation ? [Math.cos(a), Math.sin(a)] : [1, 0] },
    uSS: { type: '1i', value: out === 1 ? 1 : ss },
    uFamily: { type: '1i', value: FAMILY_CODE[p.fractal] ?? 0 },
    uPower: { type: '1f', value: power },
    uIPow: { type: '1i', value: ipow },
    uC: { type: '2f', value: [p.c_re, p.c_im] },
    uP: { type: '2f', value: [p.phoenix_re, p.phoenix_im] },
    uMaxIter: { type: '1i', value: p.max_iter },
    uR2: { type: '1f', value: p.escape_radius * p.escape_radius },
    uLogR: { type: '1f', value: Math.log(p.escape_radius) },
    uLogP: { type: '1f', value: Math.log(power) },
    uSmooth: { type: '1i', value: p.smooth ? 1 : 0 },
    uColorMode: { type: '1i', value: mode },
    uDensity: { type: '1f', value: c.color_density },
    uOffset: { type: '1f', value: c.color_offset },
    uContrast: { type: '1f', value: c.contrast },
    uInvert: { type: '1i', value: c.invert ? 1 : 0 },
    uInterior: { type: '3f', value: hexRgb(c.interior_color) },
    uLutSize: { type: '1f', value: lutSize },
    uOut: { type: '1i', value: out }
  };
}

/** Number of horizontal strips so that one draw call stays short (GPU watchdog). */
export function stripCount(width: number, height: number, maxIter: number, supersample: number): number {
  const work = width * height * Math.max(1, maxIter) * supersample * supersample;
  return Math.max(1, Math.min(height, Math.ceil(work / 1.5e8)));
}
