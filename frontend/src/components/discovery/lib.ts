/** Pure helpers of the Discovery workspace (search-space editing, sorting, CSV rows). */
import type { DiscoveryCandidate, DiscoveryMetrics } from '../../api/types';

export const WEIGHT_KEYS = ['entropy', 'edge_density', 'complexity', 'diversity', 'dimension'] as const;
export type WeightKey = (typeof WEIGHT_KEYS)[number];
/** Descriptive values reported by the backend next to the weighted criteria (never part of the score). */
export const EXTRA_KEYS = ['dimension_raw', 'dimension_r2', 'boundary_fraction', 'inside_fraction'] as const;
export const SORT_KEYS = ['score', ...WEIGHT_KEYS, ...EXTRA_KEYS] as const;
export type SortKey = (typeof SORT_KEYS)[number];

/** Metrics as returned by backend/discovery/metrics.py (descriptive extras are optional for older runs). */
export type CandidateMetrics = DiscoveryMetrics & {
  dimension_r2?: number | null;
  dimension_ci95?: [number, number] | null;
  dimension_scales?: number | null;
  boundary_fraction?: number;
};

/** At most this many candidates are compared side by side. */
export const COMPARE_MAX = 4;

/** Toggle a candidate (by rank) in the comparison selection, keeping at most `COMPARE_MAX`. */
export function toggleCompare(selected: number[], rank: number): number[] {
  if (selected.includes(rank)) return selected.filter((r) => r !== rank);
  return selected.length >= COMPARE_MAX ? selected : [...selected, rank];
}

export interface CompareRow {
  key: SortKey;
  values: (number | null)[];
  /** index of the largest value (score and weighted criteria only, unique maximum), else null */
  max: number | null;
}

/**
 * Rows of the side-by-side metric table. The largest value is marked only for the
 * score and the weighted criteria (it means "more of this property", not "better");
 * descriptive extras are shown without a mark.
 */
export function compareRows(list: DiscoveryCandidate[]): CompareRow[] {
  return SORT_KEYS.map((key) => {
    const values = list.map((c) => {
      const v = metricValue(c.metrics, key);
      return v === Number.NEGATIVE_INFINITY ? null : v;
    });
    const marked = key === 'score' || (WEIGHT_KEYS as readonly string[]).includes(key);
    let max: number | null = null;
    if (marked && list.length > 1) {
      const finite = values.filter((v): v is number => v !== null);
      if (finite.length) {
        const top = Math.max(...finite);
        const where = values.flatMap((v, i) => (v === top ? [i] : []));
        if (where.length === 1) max = where[0];
      }
    }
    return { key, values, max };
  });
}

export type Scale = 'lin' | 'log';
export type ParamType = 'float' | 'int';
export interface SpaceRow {
  key: string;
  enabled: boolean;
  lo: number;
  hi: number;
  scale: Scale;
  type: ParamType;
}

export function spaceRows(space: Record<string, [number, number, Scale, ParamType]> | undefined): SpaceRow[] {
  return Object.entries(space ?? {}).map(([key, v]) => {
    // catalogue rows come from the server: tolerate missing scale/type and numeric strings
    const [lo, hi, scale, type] = v as unknown as [unknown, unknown, Scale | undefined, ParamType | undefined];
    return { key, enabled: true, lo: Number(lo), hi: Number(hi), scale: scale ?? 'lin', type: type ?? 'float' };
  });
}

/** Validation error code of a search-space row (null when valid). */
export function rowError(r: SpaceRow): 'range' | 'logPositive' | null {
  if (!Number.isFinite(r.lo) || !Number.isFinite(r.hi) || !(r.lo < r.hi)) return 'range';
  if (r.scale === 'log' && r.lo <= 0) return 'logPositive';
  return null;
}

/** Request payload `space` for /api/discovery/jobs (enabled, valid rows only). */
export function spacePayload(rows: SpaceRow[]): Record<string, [number, number, Scale, ParamType]> {
  const out: Record<string, [number, number, Scale, ParamType]> = {};
  for (const r of rows) if (r.enabled && !rowError(r)) out[r.key] = [r.lo, r.hi, r.scale, r.type];
  return out;
}

export function metricValue(m: DiscoveryMetrics, key: SortKey): number {
  const v = (m as unknown as Record<string, number | null | undefined>)[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : Number.NEGATIVE_INFINITY;
}

/** Stable sort by a metric; ties keep backend rank order. */
export function sortCandidates(list: DiscoveryCandidate[], key: SortKey, dir: 'desc' | 'asc'): DiscoveryCandidate[] {
  const sign = dir === 'desc' ? -1 : 1;
  return [...list].sort((a, b) => {
    const va = metricValue(a.metrics, key);
    const vb = metricValue(b.metrics, key);
    if (va === vb) return a.rank - b.rank;
    if (va === Number.NEGATIVE_INFINITY) return 1;
    if (vb === Number.NEGATIVE_INFINITY) return -1;
    return sign * (va - vb);
  });
}

/** CSV rows: rank, evaluation index, all metrics, then the searched parameters (p_<name>). */
export function candidateCsvRows(list: DiscoveryCandidate[], paramKeys: string[]): Record<string, unknown>[] {
  return list.map((c) => {
    const row: Record<string, unknown> = { rank: c.rank, evaluation: c.index };
    for (const k of SORT_KEYS) row[k] = (c.metrics as unknown as Record<string, unknown>)[k] ?? null;
    for (const k of paramKeys) row[`p_${k}`] = (c.params as Record<string, unknown>)[k] ?? null;
    row.fractal = c.params.fractal ?? null;
    return row;
  });
}

/** First evaluation (1-based) at which the best-so-far curve reaches its final value. */
export function evaluationsToBest(history: number[]): number | null {
  if (!history.length) return null;
  const best = history[history.length - 1];
  const i = history.findIndex((v) => v >= best);
  return i < 0 ? null : i + 1;
}

/** A new seed for the reproducible backend generator (0 … 2^31−1). */
export function freshSeed(rand: () => number = Math.random): number {
  return Math.floor(rand() * 2147483647);
}

/** Readable parameter value (ints without decimals). */
export function fmtParam(v: unknown): string {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'string') return v;
  if (typeof v !== 'number') return JSON.stringify(v);
  if (!Number.isFinite(v)) return String(v);
  if (Number.isInteger(v)) return String(v);
  const a = Math.abs(v);
  return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(4) : v.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}
