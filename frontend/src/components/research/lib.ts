/**
 * Pure helpers of the Research Lab (formatting, chart scales, value grids,
 * CSV row builders, reproducibility checks). No measurement maths lives here:
 * every dimension / regression value comes from the backend.
 */
import type { BoxRow, MeasureResult, ResearchTarget } from '../../api/types';

// ------------------------------------------------------------------ result shapes of research jobs

export interface ResolutionRow {
  resolution: number;
  dimension: number;
  r_squared: number;
  ci_low: number;
  ci_high: number;
  scales: number;
}
export interface ReferenceValue {
  value: number;
  formula?: string | null;
  note?: string | null;
  kind?: string;
}
export interface ResolutionResult {
  kind: 'resolution';
  rows: ResolutionRow[];
  target: ResearchTarget;
  reference: ReferenceValue | null;
  config: Record<string, unknown>;
}
export interface SensitivityRow {
  value: number;
  dimension: number | null;
  r_squared: number | null;
  ci_low: number | null;
  ci_high: number | null;
  fill_fraction: number | null;
  error: string | null;
}
export interface SensitivityResult {
  kind: 'sensitivity';
  parameter: string;
  rows: SensitivityRow[];
  summary: { min: number; max: number; range: number; mean: number; std: number } | null;
  target: ResearchTarget;
  config: Record<string, unknown>;
}
export interface CompareRow {
  label: string;
  fractal: string;
  target: ResearchTarget;
  dimension: number;
  r_squared: number;
  ci_low: number;
  ci_high: number;
  fill_fraction: number;
  reference: number | null;
  rows: BoxRow[];
  mask_png?: string;
}
export interface CompareResult {
  kind: 'compare';
  rows: CompareRow[];
  config: Record<string, unknown>;
}
export type JobResult = ResolutionResult | SensitivityResult | CompareResult;

/** Parameters accepted by the backend sensitivity analysis (backend/research/experiments.py NUMERIC_PARAMS). */
export const SENSITIVITY_PARAMS = [
  'max_iter',
  'escape_radius',
  'power',
  'c_re',
  'c_im',
  'phoenix_re',
  'phoenix_im',
  'newton_degree',
  'relax_re',
  'relax_im',
  'depth',
  'points',
  'span'
] as const;
export type SensitivityParam = (typeof SENSITIVITY_PARAMS)[number];
export const INTEGER_PARAMS = new Set<string>(['max_iter', 'newton_degree', 'depth', 'points']);

// ------------------------------------------------------------------ formatting

export function fmt(v: number | null | undefined, digits = 4): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return v.toFixed(digits);
}

export function fmtSigned(v: number | null | undefined, digits = 4): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}`;
}

export function fmtPct(v: number | null | undefined, digits = 2): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${(v * 100).toFixed(digits)} %`;
}

/** Compact number for axis ticks. */
export function fmtTick(v: number, step: number): string {
  if (!Number.isFinite(v)) return '';
  const abs = Math.abs(step);
  const digits = abs >= 1 || abs === 0 ? 0 : Math.min(8, Math.ceil(-Math.log10(abs) - 1e-9));
  const out = v.toFixed(digits);
  return /^-0(\.0*)?$/.test(out) ? out.slice(1) : out;
}

/** File-name-safe slug (ASCII letters, digits, '-', '_', '.'). */
export function slug(s: string, max = 48): string {
  const out = s
    .normalize('NFKD')
    .replace(/[^\w.-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, max);
  return out || 'fractalforge';
}

export function stamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

// ------------------------------------------------------------------ value grids

/**
 * `steps` evenly spaced values from `from` to `to` inclusive (2–40).
 * Integer parameters are rounded and de-duplicated (order preserved).
 */
export function linspace(from: number, to: number, steps: number, integer = false): number[] {
  if (!Number.isFinite(from) || !Number.isFinite(to) || !Number.isFinite(steps)) return [];
  const n = Math.max(2, Math.min(40, Math.round(steps)));
  const out: number[] = [];
  for (let i = 0; i < n; i += 1) {
    const v = from + ((to - from) * i) / (n - 1);
    out.push(integer ? Math.round(v) : +v.toPrecision(12));
  }
  return integer ? Array.from(new Set(out)) : out;
}

/** Box sizes the backend uses by default for a square raster of side `n`: 1, 2, 4, … ≤ n/4. */
export function defaultBoxSizes(n: number): number[] {
  const limit = Math.max(2, Math.floor(n / 4));
  const out: number[] = [];
  for (let s = 1; s <= limit; s *= 2) out.push(s);
  return out;
}

/**
 * Fit range the backend will use (mirrors backend/research/boxcount.py): with
 * neither bound given it is 2 … max(4, n/8) px (falling back to all scales when
 * that leaves < 3); a single missing bound defaults to the smallest/largest scale.
 */
export function effectiveFitRange(n: number, lo: number | null, hi: number | null): [number, number] {
  const sizes = defaultBoxSizes(n);
  if (lo === null && hi === null) {
    const a = 2;
    const b = Math.max(4, Math.floor(n / 8));
    if (sizes.filter((s) => s >= a && s <= b).length >= 3) return [a, b];
    return [sizes[0], sizes[sizes.length - 1]];
  }
  return [lo ?? sizes[0], hi ?? sizes[sizes.length - 1]];
}

/** Number of default scales inside the effective fit range. */
export function scalesInRange(n: number, lo: number | null, hi: number | null): number {
  const [a, b] = effectiveFitRange(n, lo, hi);
  return defaultBoxSizes(n).filter((s) => s >= a && s <= b).length;
}

/** Insert a resolution into a list (64–4096, unique, sorted, ≤ 12). Returns null when rejected. */
export function addResolution(list: number[], r: number): number[] | null {
  if (!Number.isInteger(r) || r < 64 || r > 4096 || list.includes(r) || list.length >= 12) return null;
  return [...list, r].sort((a, b) => a - b);
}

/** Parse an ROI string "x0,y0,x1,y1". Empty → null; malformed → 'invalid'. */
export function parseRoi(s: string): [number, number, number, number] | null | 'invalid' {
  const txt = s.trim();
  if (!txt) return null;
  const parts = txt.split(',').map((x) => x.trim());
  if (parts.length !== 4 || parts.some((p) => !/^\d+$/.test(p))) return 'invalid';
  const [x0, y0, x1, y1] = parts.map(Number);
  if (x1 <= x0 || y1 <= y0) return 'invalid';
  return [x0, y0, x1, y1];
}

// ------------------------------------------------------------------ chart scales

export function extent(values: number[], padFrac = 0.06): [number, number] {
  const finite = values.filter((v) => Number.isFinite(v));
  if (!finite.length) return [0, 1];
  let lo = Math.min(...finite);
  let hi = Math.max(...finite);
  if (lo === hi) {
    const d = Math.abs(lo) * 0.05 || 0.5;
    lo -= d;
    hi += d;
  }
  const pad = (hi - lo) * padFrac;
  return [lo - pad, hi + pad];
}

export function linearScale(d0: number, d1: number, r0: number, r1: number): (v: number) => number {
  const k = d1 === d0 ? 0 : (r1 - r0) / (d1 - d0);
  return (v: number) => r0 + (v - d0) * k;
}

/** "Nice" tick values covering [lo, hi] (about `count` ticks). */
export function niceTicks(lo: number, hi: number, count = 5): { ticks: number[]; step: number } {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) return { ticks: [lo], step: 1 };
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const first = Math.ceil(lo / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let v = first; v <= hi + step * 1e-9; v += step) ticks.push(+v.toPrecision(12));
  return { ticks, step };
}

// ------------------------------------------------------------------ CSV row builders

export function measureCsvRows(r: MeasureResult): Record<string, unknown>[] {
  return r.rows.map((row) => ({
    box_size: row.box_size,
    count: row.count,
    log_inv_size: row.log_inv_size,
    log_count: row.log_count,
    used_in_fit: row.used_in_fit ? 1 : 0,
    local_slope: row.local_slope
  }));
}

export function measureCsvMeta(r: MeasureResult, config: Record<string, unknown>): Record<string, unknown> {
  return {
    method: r.method,
    dimension_estimate: r.dimension,
    ci95: r.ci95,
    r_squared: r.r_squared,
    slope_stderr: r.stderr,
    fit_range: r.fit_range,
    scales_used: r.scales_used,
    fill_fraction: r.fill_fraction,
    reference: r.reference ?? null,
    config_hash: r.config_hash ?? null,
    config,
    warnings: r.warnings
  };
}

export function jobCsvRows(r: JobResult): Record<string, unknown>[] {
  if (r.kind === 'compare') {
    return r.rows.map((x) => ({
      label: x.label,
      fractal: x.fractal,
      target: x.target,
      dimension: x.dimension,
      ci_low: x.ci_low,
      ci_high: x.ci_high,
      r_squared: x.r_squared,
      fill_fraction: x.fill_fraction,
      reference: x.reference
    }));
  }
  if (r.kind === 'sensitivity') {
    return r.rows.map((x) => ({
      [r.parameter]: x.value,
      dimension: x.dimension,
      ci_low: x.ci_low,
      ci_high: x.ci_high,
      r_squared: x.r_squared,
      fill_fraction: x.fill_fraction,
      error: x.error
    }));
  }
  return r.rows.map((x) => ({ ...x }));
}

// ------------------------------------------------------------------ reproducibility

export interface ReproReport {
  sameDimension: boolean;
  deltaDimension: number | null;
  sameRows: boolean;
  sameHash: boolean | null;
  identical: boolean;
}

/** Compare two measurement results bit-for-bit (dimension, box counts, fit flags, config hash). */
export function compareMeasure(
  a: Pick<MeasureResult, 'dimension' | 'rows' | 'config_hash'>,
  b: Pick<MeasureResult, 'dimension' | 'rows' | 'config_hash'>
): ReproReport {
  const sameDimension = a.dimension === b.dimension;
  const deltaDimension =
    Number.isFinite(a.dimension) && Number.isFinite(b.dimension) ? b.dimension - a.dimension : null;
  const ra = a.rows;
  const rb = b.rows;
  const sameRows =
    ra.length === rb.length &&
    ra.every((r, i) => r.box_size === rb[i].box_size && r.count === rb[i].count && r.used_in_fit === rb[i].used_in_fit);
  const sameHash = a.config_hash && b.config_hash ? a.config_hash === b.config_hash : null;
  return {
    sameDimension,
    deltaDimension,
    sameRows,
    sameHash,
    identical: sameDimension && sameRows && sameHash !== false
  };
}

/** Dimension series of a job result (for reproducibility checks of studies). */
export function jobDimensions(r: JobResult): (number | null)[] {
  return r.rows.map((x) => x.dimension);
}

export function compareJob(a: JobResult, b: JobResult): ReproReport {
  const da = jobDimensions(a);
  const db = jobDimensions(b);
  const same = da.length === db.length && da.every((v, i) => v === db[i]);
  let maxDelta: number | null = null;
  if (da.length === db.length) {
    for (let i = 0; i < da.length; i += 1) {
      const x = da[i];
      const y = db[i];
      if (x !== null && y !== null) maxDelta = Math.max(maxDelta ?? 0, Math.abs(y - x));
    }
  }
  return { sameDimension: same, deltaDimension: maxDelta, sameRows: same, sameHash: null, identical: same };
}

/** Drop heavy image payloads before a result is stored in the project file. */
export function stripImages<T>(value: T): T {
  if (Array.isArray(value)) return (value as unknown[]).map((v) => stripImages(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k.endsWith('_png') || k === 'thumbnail') continue;
      out[k] = stripImages(v);
    }
    return out as T;
  }
  return value;
}

/**
 * Intercept for drawing a backend-fitted line when only the slope D and the box
 * rows are available (compare job). An OLS line always passes through the mean
 * of the fitted points (x̄, ȳ), so b = ȳ − D·x̄ equals the backend OLS intercept.
 */
export function interceptThroughMean(rows: BoxRow[], slope: number): number | undefined {
  const fit = rows.filter((x) => x.used_in_fit);
  if (fit.length < 2 || !Number.isFinite(slope)) return undefined;
  const xm = fit.reduce((a, x) => a + x.log_inv_size, 0) / fit.length;
  const ym = fit.reduce((a, x) => a + x.log_count, 0) / fit.length;
  return ym - slope * xm;
}
