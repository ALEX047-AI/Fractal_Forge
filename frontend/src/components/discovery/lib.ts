/** Pure helpers of the Discovery workspace (search-space editing, sorting, CSV rows). */
import type { DiscoveryCandidate, DiscoveryMetrics } from '../../api/types';

export const WEIGHT_KEYS = ['entropy', 'edge_density', 'complexity', 'diversity', 'dimension'] as const;
export type WeightKey = (typeof WEIGHT_KEYS)[number];
export const SORT_KEYS = ['score', ...WEIGHT_KEYS, 'dimension_raw', 'inside_fraction'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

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
  return Object.entries(space || {}).map(([key, v]) => ({ key, enabled: true, lo: Number(v[0]), hi: Number(v[1]), scale: v[2] || 'lin', type: v[3] || 'float' }));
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
  if (typeof v !== 'number' || !Number.isFinite(v)) return String(v ?? '—');
  if (Number.isInteger(v)) return String(v);
  const a = Math.abs(v);
  return a !== 0 && (a < 1e-3 || a >= 1e5) ? v.toExponential(4) : v.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}
