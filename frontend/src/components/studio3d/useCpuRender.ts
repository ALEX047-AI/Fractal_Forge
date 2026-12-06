/** Request a frame from the server CPU sphere tracer (POST /api/render3d). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { isAbort, postForBlob, errorText } from '../../api/client';
import type { Render3DRequest } from './uniforms';

export interface CpuFrame {
  url: string;
  blob: Blob;
  ms: number;
  width: number;
  height: number;
  request: Render3DRequest;
}

export function useCpuRender() {
  const [frame, setFrame] = useState<CpuFrame | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);

  const render = useCallback(async (req: Render3DRequest) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const blob = await postForBlob('/api/render3d', req, c.signal);
      if (c.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;
      setFrame({ url, blob, ms: performance.now() - t0, width: req.width, height: req.height, request: req });
    } catch (e) {
      if (!isAbort(e)) setError(errorText(e));
    } finally {
      if (ctrl.current === c) {
        setBusy(false);
        ctrl.current = null;
      }
    }
  }, []);

  const cancel = useCallback(() => {
    ctrl.current?.abort();
    ctrl.current = null;
    setBusy(false);
  }, []);

  useEffect(
    () => () => {
      ctrl.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    []
  );

  return { frame, busy, error, render, cancel };
}
