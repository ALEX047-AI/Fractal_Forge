/** Pure helpers of the Inverse Fractal Design workspace (unit-tested). */
import type {
  InverseCandidate,
  InverseCatalog,
  InverseJobBody,
  InverseResult,
  InverseSettings,
  InverseView,
  InverseWeights,
  LocalizedNote,
  TracePoint
} from '../../api/inverse';

export const EDIT_RESOLUTIONS = [128, 192, 256] as const;
export const SEARCH_RESOLUTIONS = [48, 64, 96, 128, 160] as const;
export const WEIGHT_KEYS: (keyof InverseWeights)[] = ['roi', 'protected', 'global', 'complexity'];
export const WEIGHT_MAX: Record<keyof InverseWeights, number> = { roi: 10, protected: 10, global: 5, complexity: 0.2 };
export const WEIGHT_STEP: Record<keyof InverseWeights, number> = {
  roi: 0.1,
  protected: 0.1,
  global: 0.1,
  complexity: 0.005
};

export interface JuliaPreset {
  id: string;
  c_re: number;
  c_im: number;
}
export const JULIA_PRESETS: JuliaPreset[] = [
  { id: 'rabbit', c_re: -0.123, c_im: 0.745 },
  { id: 'spiral', c_re: -0.4, c_im: 0.6 },
  { id: 'dendrite', c_re: -0.8, c_im: 0.156 },
  { id: 'seahorse', c_re: 0.285, c_im: 0.01 }
];
export const PRESET_VIEW: InverseView = { center_x: 0, center_y: 0, span: 3.2, rotation: 0 };

export const DEFAULT_SETTINGS: InverseSettings = {
  families: ['julia'],
  method: 'multilevel',
  budget: 1500,
  seed: 42,
  resolution: 96,
  weights: { roi: 4, protected: 4, global: 1, complexity: 0.01 },
  align: 'none',
  top_k: 6,
  local: false,
  local_radius: 0.1,
  max_iter: 200,
  escape_radius: 4,
  edit_resolution: 192
};

/** Merge catalogue defaults over the built-in defaults (unknown / invalid fields are ignored). */
export function settingsFromCatalog(
  cat: InverseCatalog | null,
  base: InverseSettings = DEFAULT_SETTINGS
): InverseSettings {
  if (!cat) return base;
  const d = cat.defaults;
  const ids = new Set(cat.families.map((f) => f.id));
  const fams = d.families.filter((f) => ids.has(f));
  return {
    ...base,
    families: fams.length
      ? fams
      : base.families.filter((f) => ids.has(f)).length
        ? base.families.filter((f) => ids.has(f))
        : cat.families.slice(0, 1).map((f) => f.id),
    method: cat.methods.includes(d.method) ? d.method : cat.methods[0] || base.method,
    budget: Number.isFinite(d.budget) ? d.budget : base.budget,
    seed: Number.isFinite(d.seed) ? d.seed : base.seed,
    resolution: Number.isFinite(d.resolution) ? d.resolution : base.resolution,
    weights: { ...base.weights, ...d.weights },
    align: d.align === 'similarity' ? 'similarity' : 'none',
    top_k: Number.isFinite(d.top_k) ? d.top_k : base.top_k
  };
}

export function toggleFamily(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

// ------------------------------------------------------------------ request

export interface EncodedLayers {
  target: string;
  roi: string | null;
  protected: string | null;
}

/** Value of a free parameter in a FractalParams-like object (a_re / a_im live in formula_params.a). */
export function freeValue(params: Record<string, unknown>, name: string): number | null {
  let v: unknown = params[name];
  const m = /^([a-z])_(re|im)$/.exec(name);
  if (m && !['c', 'phoenix', 'relax'].includes(m[1])) {
    const fp = params.formula_params as Record<string, unknown> | undefined;
    const pair = fp?.[m[1]];
    v = Array.isArray(pair) ? pair[m[2] === 're' ? 0 : 1] : undefined;
  }
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/**
 * Start point of a local search: the current values of every free parameter of the
 * selected families (the backend centres each family's box on the values it knows).
 */
export function startPoint(
  cat: InverseCatalog | null,
  families: string[],
  params: Record<string, unknown>
): Record<string, number> | null {
  if (!cat) return null;
  const out: Record<string, number> = {};
  for (const f of cat.families) {
    if (!families.includes(f.id)) continue;
    for (const p of f.params) {
      const v = freeValue(params, p.name);
      if (v !== null) out[p.name] = v;
    }
  }
  return Object.keys(out).length ? out : null;
}

export function buildJobBody(
  s: InverseSettings,
  layers: EncodedLayers,
  view: InverseView,
  start: Record<string, number> | null
): InverseJobBody {
  const local = s.local && start !== null;
  return {
    target: layers.target,
    roi: layers.roi,
    protected: layers.protected,
    view: { center_x: view.center_x, center_y: view.center_y, span: view.span, rotation: view.rotation || 0 },
    base: { max_iter: s.max_iter, escape_radius: s.escape_radius },
    families: s.families,
    method: s.method,
    budget: s.budget,
    seed: s.seed,
    resolution: s.resolution,
    weights: { ...s.weights },
    align: s.align,
    start: local ? start : null,
    local_radius: local ? s.local_radius : null,
    top_k: s.top_k
  };
}

/** Problems that block starting a search (i18n keys). */
export function settingsErrors(s: InverseSettings, targetPixels: number, totalPixels: number): string[] {
  const out: string[] = [];
  if (!s.families.length) out.push('inverse.err.noFamily');
  if (targetPixels === 0) out.push('inverse.err.emptyTarget');
  else if (targetPixels === totalPixels) out.push('inverse.err.fullTarget');
  if (!(s.budget >= 10)) out.push('inverse.err.budget');
  return out;
}

// ------------------------------------------------------------------ results

export type SortKey = 'loss' | 'iou' | 'dice' | 'ssim' | 'boundary' | 'complexity';
export const SORT_KEYS: SortKey[] = ['loss', 'iou', 'dice', 'ssim', 'boundary', 'complexity'];

function sortValue(c: InverseCandidate, k: SortKey): number | null {
  switch (k) {
    case 'loss':
      return c.loss;
    case 'iou':
      return c.metrics.iou;
    case 'dice':
      return c.metrics.dice;
    case 'ssim':
      return c.metrics.ssim;
    case 'boundary':
      return c.metrics.boundary_mean_px;
    case 'complexity':
      return c.complexity;
  }
}
/** Natural direction: higher is better for overlap metrics, lower for errors. */
export const HIGHER_BETTER: Record<SortKey, boolean> = {
  loss: false,
  iou: true,
  dice: true,
  ssim: true,
  boundary: false,
  complexity: false
};

/** Sort best-first by a metric; nulls / NaN last, ties broken by backend rank. */
export function sortCandidates(list: InverseCandidate[], key: SortKey): InverseCandidate[] {
  const sign = HIGHER_BETTER[key] ? -1 : 1;
  return [...list].sort((a, b) => {
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    const na = va === null || !Number.isFinite(va);
    const nb = vb === null || !Number.isFinite(vb);
    if (na !== nb) return na ? 1 : -1;
    if (!na && !nb && va !== vb) return sign * (va - vb);
    return a.rank - b.rank;
  });
}

export function fmtNum(v: number | null | undefined, digits = 4): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  if (v !== 0 && Math.abs(v) < 10 ** -digits) return v.toExponential(2);
  return v.toFixed(digits);
}

export function fmtPct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '—';
  return `${(v * 100).toFixed(digits)} %`;
}

export function fmtFree(free: Record<string, number>, digits = 5): string {
  return Object.entries(free)
    .map(([k, v]) => `${k} = ${Number.isFinite(v) ? v.toFixed(digits) : String(v)}`)
    .join(', ');
}

/** Relative improvement of `best` over `baseline` loss (positive = better than the baseline). */
export function improvement(best: number | null | undefined, baseline: number | null | undefined): number | null {
  if (best === null || best === undefined || baseline === null || baseline === undefined) return null;
  if (!Number.isFinite(best) || !Number.isFinite(baseline) || baseline <= 0) return null;
  return (baseline - best) / baseline;
}

/** Trace sanitised for plotting: finite, sorted by evaluations, best-so-far monotone. */
export function cleanTrace(trace: TracePoint[] | null | undefined): TracePoint[] {
  const pts = (trace || [])
    .filter((p) => Number.isFinite(p.evals) && Number.isFinite(p.best_loss))
    .sort((a, b) => a.evals - b.evals);
  let best = Infinity;
  return pts.map((p) => {
    best = Math.min(best, p.best_loss);
    return { evals: p.evals, best_loss: best };
  });
}

// ------------------------------------------------------------------ export

const METRIC_COLUMNS = [
  'iou',
  'dice',
  'pixel_accuracy',
  'normalized_error',
  'boundary_mean_px',
  'boundary_hd95_px',
  'ssim',
  'roi_error',
  'outside_error',
  'protected_error'
] as const;

export function csvCell(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s: string;
  if (typeof v === 'number') s = Number.isFinite(v) ? String(v) : '';
  else if (typeof v === 'string') s = v;
  else if (Array.isArray(v)) s = v.join(' ');
  else s = JSON.stringify(v);
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** CSV of the candidate list (one row per candidate, free params as columns). */
export function candidatesCsv(list: InverseCandidate[]): string {
  const freeKeys: string[] = [];
  for (const c of list) for (const k of Object.keys(c.free)) if (!freeKeys.includes(k)) freeKeys.push(k);
  const header = ['rank', 'family', 'formula', ...freeKeys, 'loss', ...METRIC_COLUMNS, 'complexity', 'ambiguous_with'];
  const rows = list.map((c) => [
    c.rank,
    c.family,
    c.formula,
    ...freeKeys.map((k) => c.free[k]),
    c.loss,
    ...METRIC_COLUMNS.map((m) => c.metrics[m]),
    c.complexity,
    c.ambiguous_with
  ]);
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

export function experimentJson(
  name: string,
  layers: EncodedLayers,
  view: InverseView,
  settings: InverseSettings,
  result: InverseResult | null
): string {
  return JSON.stringify(
    {
      schema: 'fractalforge.inverse-experiment.v1',
      name,
      exported: new Date().toISOString(),
      target: layers.target,
      roi: layers.roi,
      protected: layers.protected,
      view,
      settings,
      result
    },
    null,
    2
  );
}

/** Readable file-name fragment. */
export function slugify(s: string, max = 40): string {
  const out = s
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, max);
  return out || 'inverse';
}

/** Restore settings from a stored experiment (tolerant to missing / foreign fields). */
export function restoreSettings(raw: unknown, base: InverseSettings = DEFAULT_SETTINGS): InverseSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const num = (k: keyof InverseSettings) =>
    typeof r[k] === 'number' && Number.isFinite(r[k]) ? r[k] : (base[k] as number);
  const w = (r.weights && typeof r.weights === 'object' ? r.weights : {}) as Record<string, unknown>;
  const weights = { ...base.weights };
  for (const k of WEIGHT_KEYS) if (typeof w[k] === 'number' && Number.isFinite(w[k])) weights[k] = w[k];
  return {
    families: Array.isArray(r.families)
      ? (r.families as unknown[]).filter((x): x is string => typeof x === 'string')
      : base.families,
    method: typeof r.method === 'string' ? r.method : base.method,
    budget: num('budget'),
    seed: num('seed'),
    resolution: num('resolution'),
    weights,
    align: r.align === 'similarity' ? 'similarity' : 'none',
    top_k: num('top_k'),
    local: r.local === true,
    local_radius: num('local_radius'),
    max_iter: num('max_iter'),
    escape_radius: num('escape_radius'),
    edit_resolution: (EDIT_RESOLUTIONS as readonly number[]).includes(r.edit_resolution as number)
      ? (r.edit_resolution as number)
      : base.edit_resolution
  };
}

/** Compact one-line text for loosely typed backend values (numbers rounded, objects as k=v). */
export function brief(v: unknown, max = 120): string {
  const one = (x: unknown, depth: number): string => {
    if (x === null || x === undefined) return '—';
    if (typeof x === 'number')
      return Number.isFinite(x) ? (Number.isInteger(x) ? String(x) : x.toPrecision(5).replace(/\.?0+$/, '')) : '—';
    if (typeof x === 'boolean') return x ? '✓' : '✗';
    if (typeof x === 'string') return x;
    if (Array.isArray(x))
      return x.length === 2 && typeof x[0] === 'string' && typeof x[1] === 'string'
        ? x[0]
        : `[${x.map((e) => one(e, depth + 1)).join(', ')}]`;
    if (typeof x === 'object') {
      const o = x as Record<string, unknown>;
      if (typeof o.formula === 'string' && depth === 0) return o.formula;
      if (depth > 1) return '{…}';
      return Object.entries(o)
        .map(([k, e]) => `${k}=${one(e, depth + 1)}`)
        .join(', ');
    }
    return typeof x === 'bigint' || typeof x === 'symbol' ? x.toString() : '—';
  };
  const s = one(v, 0);
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** A complex number given as [re, im] → "re ± im i"; other values via `brief`. */
export function fmtComplex(v: unknown, digits = 4): string {
  if (Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && Number.isFinite(x))) {
    const [re, im] = v as number[];
    return `${re.toFixed(digits)} ${im < 0 ? '−' : '+'} ${Math.abs(im).toFixed(digits)}i`;
  }
  return brief(v);
}

/** Result notes in the UI language: `notes_i18n` when the server sent it, the plain `notes` otherwise. */
export function localizedNotes(result: { notes: string[]; notes_i18n?: LocalizedNote[] }, lang: 'ru' | 'en'): string[] {
  return result.notes_i18n?.length ? result.notes_i18n.map((n) => n.text[lang] || n.text.ru) : result.notes;
}

/** Ambiguity message in the UI language (null when the result is not ambiguous). */
export function localizedAmbiguity(
  result: { ambiguity: string | null; ambiguity_i18n?: { text: { ru: string; en: string } } | null },
  lang: 'ru' | 'en'
): string | null {
  const text = result.ambiguity_i18n?.text;
  return text ? text[lang] || text.ru : result.ambiguity;
}
