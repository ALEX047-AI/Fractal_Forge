/** Animation export job state; lives in the page so switching inspector tabs does not lose it. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errorText, isAbort, waitForJob } from '../../api/client';
import type { Job } from '../../api/types';
import type { Translate } from '../../lib/i18n';

export interface JobResult {
  file: string;
  bytes: number;
  frames: number;
}

export function useExportJob(t: Translate, notify: (s: string, tone?: 'info' | 'ok' | 'warn' | 'err') => void) {
  const [job, setJob] = useState<Job<JobResult> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const pollCtrl = useRef<AbortController | null>(null);

  useEffect(() => () => pollCtrl.current?.abort(), []);

  const start = useCallback(
    async (body: Record<string, unknown>) => {
      setError(null);
      setStarting(true);
      pollCtrl.current?.abort();
      try {
        const j = await api.animationJob(body);
        setJob(j as Job<JobResult>);
        const ctrl = new AbortController();
        pollCtrl.current = ctrl;
        const final = await waitForJob<JobResult>(j.id, (u) => setJob(u), ctrl.signal, 500);
        if (final.status === 'completed') notify(t('anim.exp.done'), 'ok');
        else if (final.status === 'failed') setError(final.error || t('common.failed'));
      } catch (e) {
        if (!isAbort(e)) setError(errorText(e));
      } finally {
        setStarting(false);
      }
    },
    [notify, t]
  );

  const stop = useCallback(async () => {
    if (!job) return;
    try {
      const j = await api.cancelJob(job.id);
      setJob((prev) => (prev ? ({ ...prev, ...j } as Job<JobResult>) : prev));
    } catch (e) {
      setError(errorText(e));
    }
  }, [job]);

  return { job, error, setError, starting, start, stop };
}

export type ExportJob = ReturnType<typeof useExportJob>;
