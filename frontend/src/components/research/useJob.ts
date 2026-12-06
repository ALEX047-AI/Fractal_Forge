/**
 * Run a backend background job: submit, poll with progress, stop.
 * The server job is cancelled when the component unmounts while it runs.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, isAbort, waitForJob } from '../../api/client';
import type { Job } from '../../api/types';

export interface JobHandle<R> {
  job: Job<R> | null;
  running: boolean;
  error: string | null;
  /** Submit and wait; resolves with the final job (or null when the request failed / polling aborted). */
  run: (submit: () => Promise<Job>) => Promise<Job<R> | null>;
  stop: () => void;
  reset: () => void;
}

export function useJob<R>(): JobHandle<R> {
  const [job, setJob] = useState<Job<R> | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const jobId = useRef<string | null>(null);

  useEffect(() => () => {
    ctrl.current?.abort();
    if (jobId.current) api.cancelJob(jobId.current).catch(() => undefined);
  }, []);

  const run = useCallback(async (submit: () => Promise<Job>) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setError(null);
    setRunning(true);
    setJob(null);
    try {
      const first = (await submit()) as Job<R>;
      jobId.current = first.id;
      setJob(first);
      const final = await waitForJob<R>(first.id, (j) => setJob(j), c.signal);
      if (final.status === 'failed') setError(final.error || final.message || 'failed');
      return final;
    } catch (e) {
      if (!isAbort(e)) setError(String((e as Error).message || e));
      return null;
    } finally {
      if (ctrl.current === c) {
        jobId.current = null;
        setRunning(false);
      }
    }
  }, []);

  const stop = useCallback(() => {
    const id = jobId.current;
    if (id) api.cancelJob(id).catch((e) => setError(String((e as Error).message || e)));
  }, []);

  const reset = useCallback(() => {
    setJob(null);
    setError(null);
  }, []);

  return { job, running, error, run, stop, reset };
}
