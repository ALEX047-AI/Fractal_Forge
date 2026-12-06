/** Pure helpers for the Learning Center demos (tested in learning.test.ts). */
import type { FractalParams } from '../../api/types';
import { DEFAULT_PARAMS } from '../../lib/defaults';
import { planeToScreen, type ViewLike } from '../../lib/view';

/** Full parameters for a demo; quadratic families get power 2 explicitly. */
export function demoParams(p: Partial<FractalParams>): FractalParams {
  return { ...DEFAULT_PARAMS, power: 2, rotation: 0, smooth: true, ...p };
}

/** Magnify `view` by factor^steps keeping the plane point `(px, py)` fixed. */
export function zoomToward<T extends ViewLike>(view: T, px: number, py: number, factor: number, steps = 1): T {
  const k = Math.pow(factor, steps);
  return {
    ...view,
    center_x: px + (view.center_x - px) / k,
    center_y: py + (view.center_y - py) / k,
    span: view.span / k
  };
}

/** SVG path for an orbit in screen space. Far-away points are clamped so the path stays drawable. */
export function orbitPath(orbit: [number, number][], view: ViewLike, w: number, h: number): string {
  const lim = 4 * Math.max(w, h) + 1000;
  const clamp = (v: number) => Math.max(-lim, Math.min(lim, v));
  return orbit
    .map(([x, y], i) => {
      const s = planeToScreen(view, x, y, w, h);
      return `${i ? 'L' : 'M'}${clamp(s.px).toFixed(1)} ${clamp(s.py).toFixed(1)}`;
    })
    .join(' ');
}

export interface RecursionStats {
  pieces: number;
  scale: number;
  measure: number;
  measureKind: 'area' | 'length';
}

/** Counts of the n-th construction step (exact formulas, not raster estimates). */
export function recursionStats(family: 'sierpinski' | 'koch' | 'carpet', n: number): RecursionStats {
  if (family === 'sierpinski') return { pieces: 3 ** n, scale: 2 ** -n, measure: (3 / 4) ** n, measureKind: 'area' };
  if (family === 'carpet') return { pieces: 8 ** n, scale: 3 ** -n, measure: (8 / 9) ** n, measureKind: 'area' };
  return { pieces: 3 * 4 ** n, scale: 3 ** -n, measure: (4 / 3) ** n, measureKind: 'length' };
}

/** Logarithmic slider mapping for iteration counts: t ∈ [0, 1] -> [lo, hi]. */
export function logScale(t: number, lo: number, hi: number): number {
  const v = Math.exp(Math.log(lo) + Math.max(0, Math.min(1, t)) * (Math.log(hi) - Math.log(lo)));
  return Math.round(v);
}
export function invLogScale(v: number, lo: number, hi: number): number {
  return (Math.log(Math.max(lo, Math.min(hi, v))) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
}

/** Pixel size relative to float64 resolution at the view centre (≤ ~64 means blocky pixels). */
export function precisionRatio(view: ViewLike, width: number): number {
  const scale = Math.max(1, Math.abs(view.center_x), Math.abs(view.center_y));
  return view.span / width / (scale * 2.220446049250313e-16);
}

/** Format a number like 1.2·10⁻¹⁵ using Unicode superscripts. */
export function sci(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '—';
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= -3 && e <= 4) return String(Number(v.toPrecision(digits + 1)));
  const m = v / 10 ** e;
  return `${m.toFixed(digits - 1)}·10${superscript(e)}`;
}

const SUP: Record<string, string> = {
  '-': '⁻',
  0: '⁰',
  1: '¹',
  2: '²',
  3: '³',
  4: '⁴',
  5: '⁵',
  6: '⁶',
  7: '⁷',
  8: '⁸',
  9: '⁹'
};
export function superscript(n: number): string {
  return String(n)
    .split('')
    .map((ch) => SUP[ch] ?? ch)
    .join('');
}
