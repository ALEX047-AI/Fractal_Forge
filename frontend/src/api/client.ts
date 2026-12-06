/** Thin, typed HTTP client for the FractalForge API. */
import type {
  Catalog, ColorParams, FormulaAnalysis, FractalParams, Health, Job, MeasureResult, ProjectFile,
  ProjectSummary, RenderRequest, RenderStats, ValidationRow
} from './types';

export class ApiError extends Error {
  status: number;
  position?: number | null;
  constructor(message: string, status: number, position?: number | null) {
    super(message);
    this.status = status;
    this.position = position;
  }
}

export const isAbort = (e: unknown): boolean =>
  e instanceof DOMException ? e.name === 'AbortError' : (e as { name?: string })?.name === 'AbortError';

/** Extract a human-readable message from FastAPI error payloads. */
export function errorMessage(body: unknown, status: number): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d: { loc?: (string | number)[]; msg?: string }) => {
        const loc = (d.loc || []).filter((x) => x !== 'body').join('.');
        return loc ? `${loc}: ${d.msg}` : d.msg || '';
      })
      .join('; ');
  }
  return `HTTP ${status}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, init);
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* not JSON */
    }
    throw new ApiError(errorMessage(body, res.status), res.status, (body as { position?: number })?.position);
  }
  const type = res.headers.get('content-type') || '';
  return (type.includes('application/json') ? res.json() : res.text()) as Promise<T>;
}

const json = (body: unknown, signal?: AbortSignal, method = 'POST'): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  signal
});

export interface RenderResult {
  blob: Blob;
  url: string;
  stats: RenderStats | null;
}

export async function renderImage(req: RenderRequest, signal?: AbortSignal): Promise<RenderResult> {
  const res = await fetch('/api/render', json(req, signal));
  if (!res.ok) {
    let body: unknown = null;
    try {
      body = await res.json();
    } catch {
      /* ignore */
    }
    throw new ApiError(errorMessage(body, res.status), res.status);
  }
  const blob = await res.blob();
  let stats: RenderStats | null = null;
  try {
    stats = JSON.parse(res.headers.get('X-FF-Stats') || 'null');
  } catch {
    stats = null;
  }
  return { blob, url: URL.createObjectURL(blob), stats };
}

export async function postForBlob(path: string, body: unknown, signal?: AbortSignal): Promise<Blob> {
  const res = await fetch(path, json(body, signal));
  if (!res.ok) {
    let payload: unknown = null;
    try {
      payload = await res.json();
    } catch {
      /* ignore */
    }
    throw new ApiError(errorMessage(payload, res.status), res.status);
  }
  return res.blob();
}

export const api = {
  health: () => request<Health>('/api/health'),
  catalog: () => request<Catalog>('/api/catalog'),
  validateFormula: (formula: string, params: Record<string, number[]> = {}, signal?: AbortSignal) =>
    request<FormulaAnalysis>('/api/formula/validate', json({ formula, params }, signal)),
  orbit: (params: FractalParams, x: number, y: number, steps = 200, signal?: AbortSignal) =>
    request<{ orbit: [number, number][]; escaped_at: number | null; bounded: boolean }>(
      '/api/orbit',
      json({ ...params, x, y, steps }, signal)
    ),
  measure: (body: Record<string, unknown>, signal?: AbortSignal) =>
    request<MeasureResult>('/api/research/measure', json(body, signal)),
  measureImage: (form: FormData, signal?: AbortSignal) =>
    request<MeasureResult>('/api/research/image', { method: 'POST', body: form, signal }),
  validation: (n = 1024) =>
    request<{ rows: ValidationRow[]; resolution: number; note: string }>(`/api/research/validation?n=${n}`),
  researchJob: (body: Record<string, unknown>) => request<Job>('/api/research/jobs', json(body)),
  discoveryJob: (body: Record<string, unknown>) => request<Job>('/api/discovery/jobs', json(body)),
  animationJob: (body: Record<string, unknown>) => request<Job>('/api/animation/jobs', json(body)),
  animationState: (body: Record<string, unknown>) =>
    request<{ time: number; params: Partial<FractalParams>; color: Partial<ColorParams> }>('/api/animation/state', json(body)),
  exportImage: (body: Record<string, unknown>) => request<Job>('/api/export/image', json(body)),
  job: <R = unknown>(id: string) => request<Job<R>>(`/api/jobs/${id}`),
  cancelJob: (id: string) => request<Job>(`/api/jobs/${id}/cancel`, { method: 'POST' }),
  jobFileUrl: (id: string) => `/api/jobs/${id}/file`,
  projects: () => request<ProjectSummary[]>('/api/projects'),
  project: (id: string) => request<ProjectFile>(`/api/projects/${id}`),
  saveProject: (p: ProjectFile) => request<ProjectFile>('/api/projects', json(p)),
  deleteProject: (id: string) => request<{ deleted: string }>(`/api/projects/${id}`, { method: 'DELETE' }),
  validateProject: (raw: string) =>
    request<ProjectFile>('/api/projects/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: raw }),
  importProject: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<ProjectFile>('/api/projects/import', { method: 'POST', body: form });
  },
  projectExportUrl: (id: string) => `/api/projects/${id}/export`,
  autosave: (p: ProjectFile) => request<{ saved: number; id: string }>('/api/autosave', json(p, undefined, 'PUT')),
  loadAutosave: () => request<ProjectFile | null>('/api/autosave'),
  library: <T = Record<string, unknown>>(collection: string) => request<T[]>(`/api/library/${collection}`),
  libraryPut: <T = Record<string, unknown>>(collection: string, item: Record<string, unknown>) =>
    request<T>(`/api/library/${collection}`, json(item)),
  libraryDelete: (collection: string, id: string) =>
    request<{ deleted: string }>(`/api/library/${collection}/${id}`, { method: 'DELETE' })
};

/** Poll a background job until it finishes. Resolves with the final job state. */
export async function waitForJob<R>(
  id: string,
  onUpdate?: (job: Job<R>) => void,
  signal?: AbortSignal,
  intervalMs = 400
): Promise<Job<R>> {
  for (;;) {
    if (signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const job = await api.job<R>(id);
    onUpdate?.(job);
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') return job;
    await new Promise((r) => setTimeout(r, intervalMs));
  }
}

/** Trigger a browser download for a Blob or URL. */
export function downloadBlob(data: Blob | string, filename: string): void {
  const url = typeof data === 'string' ? data : URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function downloadCsv(rows: Record<string, unknown>[], filename: string, meta?: Record<string, unknown>,
  columns?: string[]): Promise<void> {
  const res = await fetch('/api/research/csv', json({ rows, filename, meta, columns }));
  if (!res.ok) throw new ApiError(errorMessage(await res.json().catch(() => null), res.status), res.status);
  downloadBlob(await res.blob(), filename);
}
