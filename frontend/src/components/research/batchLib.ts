/**
 * Pure helpers of batch image analysis and saved studies (types, client-side
 * upload pre-checks, form building, selection logic, chart series). The
 * measurement itself (binarisation, box-counting, statistics) runs on the backend.
 */
import type { BoxRow } from '../../api/types';

// ------------------------------------------------------------------ shapes returned by the backend

export interface BatchParams {
  threshold_mode: 'otsu' | 'fixed';
  threshold: number | null;
  invert: boolean;
  target: 'set' | 'boundary';
  fit_min: number | null;
  fit_max: number | null;
  offsets: number;
}

export interface BatchImageInfo {
  format: string;
  width: number;
  height: number;
  mode?: string;
  bytes?: number;
  sha256?: string;
}

export interface BatchRow {
  index: number;
  label: string;
  error: string | null;
  dimension: number | null;
  intercept?: number;
  r_squared?: number;
  stderr?: number;
  ci95?: [number, number];
  rows?: BoxRow[];
  fit_range?: [number, number] | null;
  scales_used?: number;
  fill_fraction?: number;
  isolated_fraction?: number;
  threshold_used?: number;
  mask_sha256?: string;
  mask_pixels?: number;
  mask_png?: string;
  image?: BatchImageInfo;
  warnings: string[];
  files?: { source: string; mask: string };
}

export interface Aggregate {
  n: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  range: number;
  std: number | null;
  sem: number | null;
  mean_ci95: [number, number] | null;
}

export interface BatchResult {
  kind: 'batch';
  batch_id: string;
  rows: BatchRow[];
  aggregate: Aggregate | null;
  failed: number;
  params: BatchParams;
  engine: string;
}

export interface Study {
  schema: string;
  id: string;
  name: string;
  notes: string;
  created: number;
  modified: number;
  engine: string;
  params: BatchParams;
  rows: BatchRow[];
  aggregate: Aggregate | null;
  failed: number;
}

export interface StudySummary {
  id: string;
  name: string;
  created: number | null;
  images?: number;
  mean?: number | null;
  std?: number | null;
  params?: BatchParams;
  ok: boolean;
  error?: string;
}

export interface RecomputeRow {
  index: number;
  label: string;
  stored: number;
  from_source: number;
  from_mask: number;
  mask_identical: boolean;
  rows_identical: boolean;
  identical: boolean;
}
export interface RecomputeReport {
  id: string;
  engine: string;
  stored_engine: string;
  rows: RecomputeRow[];
  identical: boolean;
}

export interface CompareImage {
  index: number;
  label: string;
  dimension: number;
  ci95: [number, number];
  r_squared: number;
  intercept: number;
  rows: BoxRow[];
}
export interface CompareStudy {
  id: string;
  name: string;
  created: number;
  params: BatchParams;
  aggregate: Aggregate | null;
  mean_ci_width: number | null;
  mean_r_squared: number | null;
  warnings: string[];
  delta_vs_first: number | null;
  welch_p_vs_first: number | null;
  images: CompareImage[];
  pooled: { rows: BoxRow[]; dimension: number | null; intercept: number | null } | null;
}
export interface StudyCompareResult {
  kind: 'study-compare';
  studies: CompareStudy[];
  same_params: boolean;
  note: string;
}

// ------------------------------------------------------------------ upload pre-checks (the backend re-validates)

export const MAX_BATCH_FILES = 24;
export const MAX_FILE_BYTES = 16 * 1024 * 1024; // backend default FF_MAX_UPLOAD
export const ACCEPT = 'image/png,image/jpeg,image/bmp,image/tiff';
const TYPE_RE = /^image\/(png|jpeg|bmp|x-ms-bmp|tiff)$/;
const EXT_RE = /\.(png|jpe?g|bmp|tiff?)$/i;

export interface FileLike {
  name: string;
  size: number;
  type: string;
}
export type Rejection = { name: string; reason: 'type' | 'size' | 'empty' | 'count' | 'duplicate' };

/**
 * Split picked files into accepted and rejected ones (type, size, duplicates, total count).
 * `existing` are already selected files; duplicates are detected by name + size.
 */
export function acceptFiles<F extends FileLike>(
  existing: F[],
  picked: F[],
  maxFiles = MAX_BATCH_FILES,
  maxBytes = MAX_FILE_BYTES
): { accepted: F[]; rejected: Rejection[] } {
  const accepted: F[] = [];
  const rejected: Rejection[] = [];
  const seen = new Set(existing.map((f) => `${f.name}\u0000${f.size}`));
  for (const f of picked) {
    const key = `${f.name}\u0000${f.size}`;
    if (!(TYPE_RE.test(f.type) || (!f.type && EXT_RE.test(f.name)))) rejected.push({ name: f.name, reason: 'type' });
    else if (f.size === 0) rejected.push({ name: f.name, reason: 'empty' });
    else if (f.size > maxBytes) rejected.push({ name: f.name, reason: 'size' });
    else if (seen.has(key)) rejected.push({ name: f.name, reason: 'duplicate' });
    else if (existing.length + accepted.length >= maxFiles) rejected.push({ name: f.name, reason: 'count' });
    else {
      seen.add(key);
      accepted.push(f);
    }
  }
  return { accepted, rejected };
}

/** Form fields of POST /api/research/batch (files are appended separately). */
export function batchFormFields(p: BatchParams): [string, string][] {
  const out: [string, string][] = [
    ['threshold_mode', p.threshold_mode],
    ['invert', p.invert ? 'true' : 'false'],
    ['target', p.target],
    ['offsets', String(p.offsets)]
  ];
  if (p.threshold_mode === 'fixed' && p.threshold !== null) out.push(['threshold', String(p.threshold)]);
  if (p.fit_min) out.push(['fit_min', String(p.fit_min)]);
  if (p.fit_max) out.push(['fit_max', String(p.fit_max)]);
  return out;
}

/** Client-side check of the shared parameters; returns an i18n key or null. */
export function paramsError(p: BatchParams): string | null {
  if (p.threshold_mode === 'fixed' && (p.threshold === null || !(p.threshold > 0 && p.threshold < 1)))
    return 'research.batch.err.threshold';
  if (p.fit_min && p.fit_max && p.fit_min >= p.fit_max) return 'research.fit.order';
  return null;
}

// ------------------------------------------------------------------ selection & presentation

/** Toggle an id in a selection limited to `max` entries (oldest dropped when full). */
export function toggleSelection(sel: string[], id: string, max = 8): string[] {
  if (sel.includes(id)) return sel.filter((x) => x !== id);
  const next = [...sel, id];
  return next.length > max ? next.slice(next.length - max) : next;
}

/** Successful rows only, in their original order. */
export function okRows(rows: BatchRow[]): (BatchRow & { dimension: number; rows: BoxRow[] })[] {
  return rows.filter(
    (r): r is BatchRow & { dimension: number; rows: BoxRow[] } =>
      r.error === null && typeof r.dimension === 'number' && Array.isArray(r.rows)
  );
}

/** Distinct warnings with the number of images that reported each one (most frequent first). */
export function warningCounts(rows: BatchRow[]): { text: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) for (const w of new Set(r.warnings)) m.set(w, (m.get(w) || 0) + 1);
  return [...m.entries()]
    .map(([text, count]) => ({ text, count }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
}

/** Short human description of the shared parameters (for tables). */
export function describeParams(
  p: BatchParams,
  labels: { otsu: string; fixed: string; inv: string; set: string; boundary: string; auto: string }
): string {
  const thr = p.threshold_mode === 'otsu' ? labels.otsu : `${labels.fixed} ${p.threshold}`;
  const fit = p.fit_min || p.fit_max ? `${p.fit_min ?? '…'}–${p.fit_max ?? '…'} px` : labels.auto;
  return [thr, p.invert ? labels.inv : null, p.target === 'boundary' ? labels.boundary : labels.set, fit]
    .filter(Boolean)
    .join(' · ');
}

export interface Series {
  key: string;
  label: string;
  color?: string;
  rows: BoxRow[];
  dimension?: number;
  intercept?: number;
}

/**
 * Series of the overlaid log-log plot for a study comparison: the pooled
 * (mean log N) curve of each study, or every image coloured by its study.
 */
export function compareSeries(studies: CompareStudy[], mode: 'pooled' | 'images', colors: string[]): Series[] {
  const out: Series[] = [];
  studies.forEach((s, i) => {
    const color = colors[i % colors.length];
    if (mode === 'pooled') {
      if (s.pooled?.rows.length) {
        out.push({
          key: s.id,
          label: `${i + 1}. ${s.name}`,
          color,
          rows: s.pooled.rows,
          dimension: s.pooled.dimension ?? undefined,
          intercept: s.pooled.intercept ?? undefined
        });
      }
    } else {
      s.images.forEach((im) =>
        out.push({
          key: `${s.id}:${im.index}`,
          label: `${i + 1}. ${s.name} · ${im.index + 1}. ${im.label}`,
          color,
          rows: im.rows,
          dimension: im.dimension,
          intercept: im.intercept
        })
      );
    }
  });
  return out;
}

export function isBatchResult(r: unknown): r is BatchResult {
  if (typeof r !== 'object' || r === null) return false;
  const x = r as Partial<BatchResult>;
  return x.kind === 'batch' && Array.isArray(x.rows) && typeof x.batch_id === 'string';
}
