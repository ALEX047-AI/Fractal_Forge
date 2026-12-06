/**
 * React glue for the WebGL 2D renderer: decides GPU vs CPU, owns the renderer,
 * draws the latest parameters once per animation frame and falls back to the
 * server on any failure (no WebGL, compile/link error, lost context, LUT fetch).
 */
import { errorText } from '../../api/client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ColorParams, FractalParams } from '../../api/types';
import { buildUniforms, chooseEngine, type ComputeMode, type EngineChoice } from './engine';
import { fetchLut } from './lut';
import { EscapeRenderer, probeWebGL } from './renderer2d';
import type { GLApi } from './shader2d';

export interface GpuEngineInfo extends EngineChoice {
  api?: GLApi | null;
  gpu?: string;
  failure?: string | null;
}

interface Options {
  mode: ComputeMode;
  params: FractalParams;
  color: ColorParams;
  width: number;
  height: number;
  supersample: number;
  /** a frame was drawn (ms incl. GPU sync) */
  onFrame?: (ms: number, info: GpuEngineInfo) => void;
  /** the GPU path failed and the CPU takes over */
  onFail?: (message: string) => void;
  lostMessage: string;
}

export function useGpu2d({ mode, params, color, width, height, supersample, onFrame, onFail, lostMessage }: Options) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<EscapeRenderer | null>(null);
  const [canvasKey, setCanvasKey] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const [gpuName, setGpuName] = useState('');
  const api = useMemo(() => (mode === 'cpu' ? null : probeWebGL()), [mode]);
  const choice = chooseEngine(mode, params, color, width, { webgl: Boolean(api), failed: Boolean(failure) });
  const active = choice.engine === 'gpu';

  const cb = useRef({ onFrame, onFail });
  cb.current = { onFrame, onFail };
  const info = useRef<GpuEngineInfo>({ ...choice });
  info.current = { ...choice, api: rendererRef.current?.api ?? api, gpu: gpuName, failure };

  const fail = useCallback((msg: string) => {
    rendererRef.current?.dispose();
    rendererRef.current = null;
    setFailure((prev) => prev ?? msg);
    cb.current.onFail?.(msg);
  }, []);

  // context loss -> CPU
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return undefined;
    const onLost = (e: Event) => {
      e.preventDefault();
      fail(lostMessage);
    };
    cv.addEventListener('webglcontextlost', onLost);
    return () => cv.removeEventListener('webglcontextlost', onLost);
  }, [canvasKey, fail, lostMessage]);

  const frameKey = active ? JSON.stringify([params, color, width, height, supersample]) : '';

  useEffect(() => {
    if (!active || width < 8 || height < 8) return undefined;
    const cv = canvasRef.current;
    if (!cv) return undefined;
    if (!rendererRef.current || rendererRef.current.lost) {
      const made = EscapeRenderer.create(cv);
      if ('failure' in made) {
        fail(`${made.failure.reason}: ${made.failure.log.slice(0, 160)}`);
        return undefined;
      }
      rendererRef.current = made.renderer;
      setGpuName(made.renderer.gpu);
    }
    const r = rendererRef.current;
    let cancelled = false;
    let raf = 0;
    fetchLut(color)
      .then((lut) => {
        if (cancelled) return;
        raf = requestAnimationFrame(() => {
          if (cancelled || r !== rendererRef.current) return;
          r.setLut(lut.key, lut.rgb, lut.size);
          const u = buildUniforms(params, color, width, height, supersample, lut.size);
          const ms = r.render(u, width, height, params.max_iter, supersample);
          if (ms < 0 || r.lost) fail(lostMessage);
          else cb.current.onFrame?.(ms, { ...info.current, api: r.api, gpu: r.gpu });
        });
      })
      .catch((e: unknown) => {
        if (!cancelled) fail(`LUT: ${errorText(e)}`);
      });
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frameKey, active, canvasKey]);

  useEffect(() => () => rendererRef.current?.dispose(), []);

  /** Forget a failure and try the GPU again on a fresh canvas. */
  const retry = useCallback(() => {
    rendererRef.current?.dispose();
    rendererRef.current = null;
    setFailure(null);
    setCanvasKey((k) => k + 1);
  }, []);

  return { canvasRef, canvasKey, active, choice, failure, retry, info: info.current };
}
