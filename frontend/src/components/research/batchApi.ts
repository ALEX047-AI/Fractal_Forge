/** HTTP calls of batch image analysis and saved studies (backend/api/routes_research_batch.py). */
import { ApiError, downloadBlob, errorMessage } from '../../api/client';
import type { Job } from '../../api/types';
import type { BatchParams, RecomputeReport, Study, StudyCompareResult, StudySummary } from './batchLib';
import { batchFormFields } from './batchLib';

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
  return res.json() as Promise<T>;
}

const post = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const batchApi = {
  submit: (files: File[], params: BatchParams) => {
    const form = new FormData();
    for (const f of files) form.append('files', f, f.name);
    for (const [k, v] of batchFormFields(params)) form.append(k, v);
    return call<Job>('/api/research/batch', { method: 'POST', body: form });
  },
  batchCsvUrl: (jobId: string) => `/api/research/batch/${encodeURIComponent(jobId)}/export.csv`,
  batchJsonUrl: (jobId: string) => `/api/research/batch/${encodeURIComponent(jobId)}/export.json`,
  studies: () => call<StudySummary[]>('/api/research/studies'),
  study: (id: string) => call<Study>(`/api/research/studies/${encodeURIComponent(id)}`),
  save: (batchId: string, name: string, notes = '') => call<Study>('/api/research/studies', post({ batch_id: batchId, name, notes })),
  remove: (id: string) => call<{ deleted: string }>(`/api/research/studies/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  recompute: (id: string) => call<RecomputeReport>(`/api/research/studies/${encodeURIComponent(id)}/recompute`, { method: 'POST' }),
  compare: (ids: string[]) => call<StudyCompareResult>('/api/research/studies/compare', post({ ids })),
  studyCsvUrl: (id: string) => `/api/research/studies/${encodeURIComponent(id)}/export.csv`,
  studyJsonUrl: (id: string, images: boolean) => `/api/research/studies/${encodeURIComponent(id)}/export.json${images ? '?images=true' : ''}`,
  fileUrl: (id: string, index: number, kind: 'source' | 'mask') =>
    `/api/research/studies/${encodeURIComponent(id)}/files/${index}/${kind}`
};

/** Download a backend export (keeps the server-provided file name; errors surface as ApiError). */
export async function downloadUrl(url: string, fallbackName: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new ApiError(errorMessage(await res.json().catch(() => null), res.status), res.status);
  const cd = res.headers.get('content-disposition') || '';
  const m = /filename="([^"]+)"/.exec(cd);
  downloadBlob(await res.blob(), m ? m[1] : fallbackName);
}
