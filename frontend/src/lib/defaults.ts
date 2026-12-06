import type { ColorParams, FractalParams, FractalSpec } from '../api/types';
import { isHp } from './hpdec';
import { reconcileHp } from './view';

export const DEFAULT_PARAMS: FractalParams = {
  fractal: 'mandelbrot',
  center_x: -0.6,
  center_y: 0,
  span: 3.4,
  rotation: 0,
  max_iter: 250,
  escape_radius: 4,
  power: 3,
  c_re: -0.7,
  c_im: 0.27015,
  phoenix_re: -0.5,
  phoenix_im: 0,
  newton_degree: 3,
  relax_re: 1,
  relax_im: 0,
  depth: 8,
  fill: false,
  points: 800000,
  seed: 1,
  lyapunov_seq: 'AABAB',
  formula: 'z^2 + c',
  formula_mode: 'mandelbrot',
  formula_params: {},
  smooth: true
};

export const DEFAULT_COLOR: ColorParams = {
  palette: 'cosmic',
  stops: null,
  interpolation: 'linear',
  color_mode: 'cyclic',
  color_density: 1,
  color_offset: 0,
  contrast: 1,
  invert: false,
  interior_color: '#070a12'
};

/** Parameters for a family: catalogue defaults + default viewport. */
export function paramsForFamily(spec: FractalSpec, base: FractalParams = DEFAULT_PARAMS): FractalParams {
  const next: FractalParams = { ...base, fractal: spec.id };
  for (const p of spec.params) {
    (next as unknown as Record<string, unknown>)[p.key as string] = p.default;
  }
  next.center_x = spec.view.center_x;
  next.center_y = spec.view.center_y;
  next.span = spec.view.span;
  next.rotation = spec.view.rotation ?? 0;
  return next;
}

/** Keep only known keys and fill the rest with defaults (robust import of partial data). */
export function sanitizeParams(p: Partial<FractalParams> | undefined | null): FractalParams {
  const out = { ...DEFAULT_PARAMS };
  if (!p) return out;
  for (const k of Object.keys(DEFAULT_PARAMS) as (keyof FractalParams)[]) {
    const v = p[k];
    if (v === undefined || v === null) continue;
    if (typeof DEFAULT_PARAMS[k] === 'number' && (typeof v !== 'number' || !Number.isFinite(v))) continue;
    (out as unknown as Record<string, unknown>)[k] = v;
  }
  // optional exact decimal centre (deep zoom): kept only as a valid pair that matches the float centre
  if (isHp(p.center_x_hp) && isHp(p.center_y_hp)) {
    return reconcileHp({ ...out, center_x_hp: p.center_x_hp.trim(), center_y_hp: p.center_y_hp.trim() });
  }
  return out;
}

export function sanitizeColor(c: Partial<ColorParams> | undefined | null): ColorParams {
  const out = { ...DEFAULT_COLOR };
  if (!c) return out;
  for (const k of Object.keys(DEFAULT_COLOR) as (keyof ColorParams)[]) {
    const v = c[k];
    if (v === undefined) continue;
    (out as unknown as Record<string, unknown>)[k] = v;
  }
  return out;
}
