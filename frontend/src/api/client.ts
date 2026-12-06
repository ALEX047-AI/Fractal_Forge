/**
 * Typed HTTP client for the FractalForge API.
 *
 * Every request goes through `apiFetch`, which adds `Accept-Language` with the current UI
 * language so that the backend localises error texts (`{code, detail, params}`) itself.
 */
import type {
  Catalog,
  ColorParams,
  FormulaAnalysis,
  FractalParams,
  Health,
  Job,
  MeasureResult,
  ProjectFile,
  ProjectSummary,
  RenderRequest,
  RenderStats,
  ValidationRow
} from './types';

export type ApiLanguage = 'ru' | 'en';
export type ErrorParams = Record<string, string | number | boolean | null>;

let language: ApiLanguage = 'ru';

/** Language sent in `Accept-Language`; set by the store whenever the UI language changes. */
export function setApiLanguage(lang: ApiLanguage): void {
  language = lang;
}

export class ApiError extends Error {
  readonly status: number;
  /** stable machine code from the backend message catalogue (absent for framework errors) */
  readonly code: string | null;
  readonly params: ErrorParams;
  /** character position of a formula error, when the server reports one */
  readonly position: number | null;
  constructor(
    message: string,
    status: number,
    extra: { code?: string | null; params?: ErrorParams; position?: number | null } = {}
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = extra.code ?? null;
    this.params = extra.params ?? {};
    this.position = extra.position ?? null;
  }
}

export const isAbort = (e: unknown): boolean =>
  e instanceof DOMException
    ? e.name === 'AbortError'
    : typeof e === 'object' && e !== null && (e as { name?: unknown }).name === 'AbortError';

/** Text to show the user for any caught error (the backend `detail` for API errors). */
export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  return String(e);
}

interface ValidationIssue {
  loc?: (string | number)[];
  msg?: string;
}

/** Human-readable message of an error payload: `{detail: string}` or a FastAPI validation list. */
export function errorMessage(body: unknown, status: number): string {
  const detail = typeof body === 'object' && body !== null ? (body as { detail?: unknown }).detail : undefined;
  if (typeof detail === 'string' && detail) return detail;
  if (Array.isArray(detail) && detail.length) {
    return (detail as ValidationIssue[])
      .map((d) => {
        const loc = (d.loc ?? []).filter((x) => x !== 'body').join('.');
        const msg = d.msg ?? '';
        return loc ? `${loc}: ${msg}` : msg;
      })
      .join('; ');
  }
  return `HTTP ${status}`;
}

/** Build an ApiError from a failed response (the body is JSON when the backend produced it). */
export async function responseError(res: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // proxies and static handlers may answer with HTML or an empty body
  }
  const obj = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  return new ApiError(errorMessage(body, res.status), res.status, {
    code: typeof obj.code === 'string' ? obj.code : null,
    params: typeof obj.params === 'object' && obj.params !== null ? (obj.params as ErrorParams) : {},
    position: typeof obj.position === 'number' ? obj.position : null
  });
}

/** `fetch` with the API headers; rejects with ApiError on a non-2xx status. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has('Accept-Language')) headers.set('Accept-Language', language);
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) throw await responseError(res);
  return res;
}

/** JSON (or text) response of an API call. */
export async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(path, init);
  const type = res.headers.get('content-type') || '';
  return (type.includes('application/json') ? res.json() : res.text()) as Promise<T>;
}

export const jsonInit = (body: unknown, signal?: AbortSignal, method = 'POST'): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  signal
});

export interface RenderResult {
  blob: Blob;
  /** object URL of `blob`; the caller owns it and must revoke it */
  url: string;
  stats: RenderStats | null;
}

export async function renderImage(req: RenderRequest, signal?: AbortSignal): Promise<RenderResult> {
  const res = await apiFetch('/api/render', jsonInit(req, signal));
  const blob = await res.blob();
  let stats: RenderStats | null = null;
  try {
    stats = JSON.parse(res.headers.get('X-FF-Stats') || 'null') as RenderStats | null;
  } catch {
    stats = null;
  }
  return { blob, url: URL.createObjectURL(blob), stats };
}

export async function postForBlob(path: string, body: unknown, signal?: AbortSignal): Promise<Blob> {
  const res = await apiFetch(path, jsonInit(body, signal));
  return res.blob();
}

export const api = {
  health: () => request<Health>('/api/health'),
  catalog: () => request<Catalog>('/api/catalog'),
  validateFormula: (formula: string, params: Record<string, number[]> = {}, signal?: AbortSignal) =>
    request<FormulaAnalysis>('/api/formula/validate', jsonInit({ formula, params }, signal)),
  orbit: (params: FractalParams, x: number, y: number, steps = 200, signal?: AbortSignal) =>
    request<{ orbit: [number, number][]; escaped_at: number | null; bounded: boolean }>(
      '/api/orbit',
      jsonInit({ ...params, x, y, steps }, signal)
    ),
  measure: (body: Record<string, unknown>, signal?: AbortSignal) =>
    request<MeasureResult>('/api/research/measure', jsonInit(body, signal)),
  measureImage: (form: FormData, signal?: AbortSignal) =>
    request<MeasureResult>('/api/research/image', { method: 'POST', body: form, signal }),
  validation: (n = 1024) =>
    request<{ rows: ValidationRow[]; resolution: number; note: string }>(`/api/research/validation?n=${n}`),
  researchJob: (body: Record<string, unknown>) => request<Job>('/api/research/jobs', jsonInit(body)),
  discoveryJob: (body: Record<string, unknown>) => request<Job>('/api/discovery/jobs', jsonInit(body)),
  animationJob: (body: Record<string, unknown>) => request<Job>('/api/animation/jobs', jsonInit(body)),
  animationState: (body: Record<string, unknown>, signal?: AbortSignal) =>
    request<{ time: number; params: Partial<FractalParams>; color: Partial<ColorParams> }>(
      '/api/animation/state',
      jsonInit(body, signal)
    ),
  exportImage: (body: Record<string, unknown>) => request<Job>('/api/export/image', jsonInit(body)),
  job: <R = unknown>(id: string, signal?: AbortSignal) => request<Job<R>>(`/api/jobs/${id}`, { signal }),
  cancelJob: (id: string) => request<Job>(`/api/jobs/${id}/cancel`, { method: 'POST' }),
  jobFileUrl: (id: string) => `/api/jobs/${id}/file`,
  projects: () => request<ProjectSummary[]>('/api/projects'),
  project: (id: string) => request<ProjectFile>(`/api/projects/${id}`),
  saveProject: (p: ProjectFile) => request<ProjectFile>('/api/projects', jsonInit(p)),
  deleteProject: (id: string) => request<{ deleted: string }>(`/api/projects/${id}`, { method: 'DELETE' }),
  validateProject: (raw: string) =>
    request<ProjectFile>('/api/projects/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw
    }),
  importProject: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<ProjectFile>('/api/projects/import', { method: 'POST', body: form });
  },
  projectExportUrl: (id: string) => `/api/projects/${id}/export`,
  autosave: (p: ProjectFile) => request<{ saved: number; id: string }>('/api/autosave', jsonInit(p, undefined, 'PUT')),
  loadAutosave: () => request<ProjectFile | null>('/api/autosave'),
  library: <T>(collection: string) => request<T[]>(`/api/library/${collection}`),
  libraryPut: <T>(collection: string, item: object) => request<T>(`/api/library/${collection}`, jsonInit(item)),
  libraryDelete: (collection: string, id: string) =>
    request<{ deleted: string }>(`/api/library/${collection}/${id}`, { method: 'DELETE' })
};

const abortError = () => new DOMException('aborted', 'AbortError');

/** Resolve after `ms`, or reject with AbortError as soon as `signal` fires. */
function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(id);
      reject(abortError());
    };
    const id = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/** Poll a background job until it finishes. Resolves with the final job state. */
export async function waitForJob<R>(
  id: string,
  onUpdate?: (job: Job<R>) => void,
  signal?: AbortSignal,
  intervalMs = 400
): Promise<Job<R>> {
  for (;;) {
    if (signal?.aborted) throw abortError();
    const job = await api.job<R>(id, signal);
    onUpdate?.(job);
    if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') return job;
    await sleep(intervalMs, signal);
  }
}

/** Trigger a browser download for a Blob or a data URL. */
export function downloadBlob(data: Blob | string, filename: string): void {
  const url = typeof data === 'string' ? data : URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking synchronously can cancel the download in some browsers; give it time to start.
  if (typeof data !== 'string') setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Download a backend file through `fetch` (so errors are reported as localised ApiError instead of a
 * broken browser download); keeps the server-provided file name when there is one.
 */
export async function downloadUrl(url: string, fallbackName: string): Promise<void> {
  const res = await apiFetch(url);
  const disposition = res.headers.get('content-disposition') || '';
  const star = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
  const plain = /filename="([^"]+)"/i.exec(disposition);
  const name = star ? decodeURIComponent(star[1]) : plain ? plain[1] : fallbackName;
  downloadBlob(await res.blob(), name);
}

export async function downloadCsv(
  rows: Record<string, unknown>[],
  filename: string,
  meta?: Record<string, unknown>,
  columns?: string[]
): Promise<void> {
  const res = await apiFetch('/api/research/csv', jsonInit({ rows, filename, meta, columns }));
  downloadBlob(await res.blob(), filename);
}
