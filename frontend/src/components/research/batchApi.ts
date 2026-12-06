/** HTTP calls of batch image analysis and saved studies (backend/api/routes_research_batch.py). */
import { jsonInit, request } from '../../api/client';
import type { Job } from '../../api/types';
import type { BatchParams, RecomputeReport, Study, StudyCompareResult, StudySummary } from './batchLib';
import { batchFormFields } from './batchLib';

const call = request;
const post = (body: unknown): RequestInit => jsonInit(body);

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
  save: (batchId: string, name: string, notes = '') =>
    call<Study>('/api/research/studies', post({ batch_id: batchId, name, notes })),
  remove: (id: string) =>
    call<{ deleted: string }>(`/api/research/studies/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  recompute: (id: string) =>
    call<RecomputeReport>(`/api/research/studies/${encodeURIComponent(id)}/recompute`, { method: 'POST' }),
  compare: (ids: string[]) => call<StudyCompareResult>('/api/research/studies/compare', post({ ids })),
  studyCsvUrl: (id: string) => `/api/research/studies/${encodeURIComponent(id)}/export.csv`,
  studyJsonUrl: (id: string, images: boolean) =>
    `/api/research/studies/${encodeURIComponent(id)}/export.json${images ? '?images=true' : ''}`,
  fileUrl: (id: string, index: number, kind: 'source' | 'mask') =>
    `/api/research/studies/${encodeURIComponent(id)}/files/${index}/${kind}`
};
