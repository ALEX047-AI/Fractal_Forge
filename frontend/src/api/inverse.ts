/**
 * Typed client for the Inverse Fractal Design API (docs/INVERSE_API_CONTRACT.md).
 * Masks travel as greyscale PNG data URLs; a pixel is inside when its value is > 127.
 */
import { ApiError, errorMessage } from './client';
import type { FractalParams, Job } from './types';

export type Pair = [string, string];

export interface InverseView {
  center_x: number;
  center_y: number;
  span: number;
  rotation: number;
}

export interface InverseParamRange {
  name: string;
  lo: number;
  hi: number;
}

export interface InverseFamily {
  id: string;
  name: Pair | string;
  formula: string;
  params: InverseParamRange[];
  complexity: number;
}

export interface InverseWeights {
  roi: number;
  protected: number;
  global: number;
  complexity: number;
}

export type InverseAlign = 'none' | 'similarity';

export interface InverseDefaults {
  families: string[];
  method: string;
  budget: number;
  seed: number;
  resolution: number;
  weights: InverseWeights;
  align: InverseAlign;
  top_k: number;
}

export interface InverseCatalog {
  families: InverseFamily[];
  methods: string[];
  defaults: InverseDefaults;
  /** families used by Formula Discovery when none are given */
  discovery_families?: string[];
  limits?: { max_mask_side: number; max_budget: number };
}

export interface MaskResponse {
  mask: string;
  width: number;
  height: number;
  coverage: number;
}

export interface InverseMetrics {
  iou: number;
  dice: number;
  pixel_accuracy: number;
  normalized_error: number;
  boundary_mean_px: number | null;
  boundary_hd95_px: number | null;
  ssim: number | null;
  roi_error: number | null;
  outside_error: number | null;
  protected_error: number | null;
}

export interface InverseCandidate {
  rank: number;
  family: string;
  params: Partial<FractalParams> & Record<string, unknown>;
  free: Record<string, number>;
  formula: string;
  loss: number;
  complexity: number;
  metrics: InverseMetrics;
  mask: string;
  diff: string;
  ambiguous_with: number[];
  /** viewport of the candidate render (differs from the request view when align = similarity) */
  view?: InverseView;
}

export interface InverseBaseline {
  method: string;
  best_loss: number | null;
  best_metrics: Partial<InverseMetrics>;
  evaluations: number;
  best_family?: string;
  best_free?: Record<string, number>;
  best_formula?: string;
  elapsed_s?: number;
}

export interface TracePoint {
  evals: number;
  best_loss: number;
}

export interface InverseResult {
  candidates: InverseCandidate[];
  baseline: InverseBaseline | null;
  trace: TracePoint[];
  evaluations: number;
  elapsed_s: number;
  seed: number;
  method: string;
  resolution: number;
  families: string[];
  engine: string;
  reachable: boolean;
  notes: string[];
  ambiguity: string | null;
  output_resolution?: number;
  align?: string;
  budget?: number;
  engine_version?: string;
}

export interface InverseSettings {
  families: string[];
  method: string;
  budget: number;
  seed: number;
  resolution: number;
  weights: InverseWeights;
  align: InverseAlign;
  top_k: number;
  local: boolean;
  local_radius: number;
  max_iter: number;
  escape_radius: number;
  /** editing resolution (mask side, px) */
  edit_resolution: number;
}

export interface InverseJobBody {
  target: string;
  roi: string | null;
  protected: string | null;
  view: InverseView;
  base: { max_iter: number; escape_radius: number };
  families: string[];
  method: string;
  budget: number;
  seed: number;
  resolution: number;
  weights: InverseWeights;
  align: InverseAlign;
  start: Record<string, number> | null;
  local_radius: number | null;
  top_k: number;
}

export interface EvaluateResponse {
  metrics: InverseMetrics;
  mask: string;
  diff: string;
  loss: number;
}

export interface ExperimentDoc {
  id?: string;
  name: string;
  created?: number | string;
  target: string;
  roi: string | null;
  protected: string | null;
  view: InverseView;
  settings: Record<string, unknown>;
  result: InverseResult | null;
  source?: Record<string, unknown> | null;
}

export interface ExperimentSummary {
  id: string;
  name: string;
  created: number | string;
  best_family: string | null;
  best_formula?: string | null;
  best_iou: number | null;
}

export interface BenchmarkRow {
  id: string;
  title: string | Pair;
  truth: unknown;
  recovered: unknown;
  param_error: number | null;
  iou: number | null;
  success: boolean;
  criterion: string;
  evaluations: number;
  elapsed_s: number;
  baseline: unknown;
}

export interface DiscoverBody {
  target: string;
  view: InverseView;
  base: { max_iter: number; escape_radius: number };
  families: string[] | null;
  budget_per_family: number;
  seed: number;
  resolution: number;
  complexity_weight: number;
  tolerance: number;
  align: InverseAlign;
}

export interface DiscoverRow {
  rank: number;
  family: string;
  name: Pair | string;
  template: string;
  complexity: number;
  loss: number;
  score: number;
  formula: string;
  free: Record<string, number>;
  params: Partial<FractalParams> & Record<string, unknown>;
  metrics: InverseMetrics;
  mask: string;
  diff: string;
  equivalent: boolean;
  alternatives_within_family?: string[];
  evaluations: number;
  elapsed_s: number;
}

export interface DiscoverResult {
  ranking: DiscoverRow[];
  best: string | null;
  equivalent: string[];
  notes: string[];
  complexity_weight: number;
  tolerance: number;
  seed: number;
  budget_per_family: number;
  resolution: number;
  elapsed_s: number;
}

export interface BenchmarkResult {
  criteria: unknown;
  experiments: BenchmarkRow[];
  summary: unknown;
}

// ------------------------------------------------------------------ transport

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* not JSON */
    }
    throw new ApiError(errorMessage(body, res.status), res.status);
  }
  const type = res.headers.get('content-type') || '';
  return (type.includes('application/json') ? res.json() : res.text()) as Promise<T>;
}

const post = (body: unknown, signal?: AbortSignal): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  signal
});

const BASE = '/api/inverse';

export const inverseApi = {
  catalog: (signal?: AbortSignal) => call<InverseCatalog>(`${BASE}/catalog`, { signal }),
  maskFromParams: (params: Partial<FractalParams>, width: number, height: number, signal?: AbortSignal) =>
    call<MaskResponse>(`${BASE}/mask/from-params`, post({ params, width, height }, signal)),
  maskFromImage: (file: Blob, opts: { width: number; height: number; mode: 'otsu' | 'threshold'; threshold: number; invert: boolean },
    signal?: AbortSignal) => {
    const form = new FormData();
    form.append('file', file);
    form.append('width', String(opts.width));
    form.append('height', String(opts.height));
    form.append('mode', opts.mode);
    form.append('threshold', String(opts.threshold));
    form.append('invert', String(opts.invert));
    return call<MaskResponse>(`${BASE}/mask/from-image`, { method: 'POST', body: form, signal });
  },
  evaluate: (body: { target: string; roi?: string | null; protected?: string | null; view: InverseView; params: Partial<FractalParams>;
    weights?: InverseWeights }, signal?: AbortSignal) => call<EvaluateResponse>(`${BASE}/evaluate`, post(body, signal)),
  job: (body: InverseJobBody) => call<Job>(`${BASE}/jobs`, post(body)),
  experiments: () => call<ExperimentSummary[]>(`${BASE}/experiments`),
  experiment: (id: string) => call<ExperimentDoc>(`${BASE}/experiments/${encodeURIComponent(id)}`),
  saveExperiment: (doc: ExperimentDoc) => call<ExperimentSummary>(`${BASE}/experiments`, post(doc)),
  deleteExperiment: (id: string) => call<unknown>(`${BASE}/experiments/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  experimentCsvUrl: (id: string) => `${BASE}/experiments/${encodeURIComponent(id)}/csv`,
  discoverJob: (body: DiscoverBody) => call<Job>(`${BASE}/discover/jobs`, post(body)),
  benchmarkJob: (quick: boolean) => call<Job>(`${BASE}/benchmarks/jobs`, post({ quick }))
};
