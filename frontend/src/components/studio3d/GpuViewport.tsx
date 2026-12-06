/**
 * WebGL viewport: renders only when something changed (no idle redraw loop).
 * While the user drags/zooms the resolution is lowered adaptively ("load
 * limiting"); when the gesture ends one frame is drawn at full quality.
 */
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import type { Stop } from '../../api/types';
import type { CameraState } from './camera';
import { RayMarcher, type GLApi, type GLFailure } from './glRenderer';
import type { Studio3DSettings } from './settings';
import { adaptScale, buildUniforms, canvasSize } from './uniforms';
import { useOrbitInput } from './useOrbitInput';

export interface FrameStats {
  ms: number;
  width: number;
  height: number;
  scale: number;
  interactive: boolean;
  api: GLApi;
  gpu: string;
}

export interface GpuViewportHandle {
  /** Render a full-quality frame and return it as PNG. */
  snapshot: () => Promise<Blob | null>;
  canvas: () => HTMLCanvasElement | null;
}

interface Props {
  settings: Studio3DSettings;
  stops: Stop[];
  ariaLabel: string;
  onCamera: (c: CameraState) => void;
  onReset: () => void;
  onStats: (s: FrameStats) => void;
  onFailure: (f: GLFailure | { reason: 'lost'; log: string }) => void;
}

const GpuViewport = forwardRef<GpuViewportHandle, Props>(function GpuViewport(
  { settings, stops, ariaLabel, onCamera, onReset, onStats, onFailure },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const marcherRef = useRef<RayMarcher | null>(null);
  const rafRef = useRef(0);
  const interactingRef = useRef(false);
  const interactiveScaleRef = useRef(0.5);
  const [interacting, setInteracting] = useState(false);
  const cbRef = useRef({ onStats, onFailure });
  cbRef.current = { onStats, onFailure };

  const uniforms = useMemo(() => buildUniforms(settings, stops), [settings, stops]);
  const stateRef = useRef({ uniforms, renderScale: settings.renderScale, adaptive: settings.adaptive });
  stateRef.current = { uniforms, renderScale: settings.renderScale, adaptive: settings.adaptive };

  const draw = useCallback((forceFull = false) => {
    rafRef.current = 0;
    const canvas = canvasRef.current;
    const m = marcherRef.current;
    if (!canvas || !m || m.lost) return;
    const { uniforms: u, renderScale, adaptive } = stateRef.current;
    const interactive = !forceFull && interactingRef.current && adaptive;
    const scale = interactive ? Math.min(renderScale, interactiveScaleRef.current) : renderScale;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    const { width, height } = canvasSize(rect.width, rect.height, window.devicePixelRatio || 1, scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ms = m.render(u);
    if (interactive) interactiveScaleRef.current = adaptScale(interactiveScaleRef.current, ms, renderScale);
    cbRef.current.onStats({ ms, width, height, scale, interactive, api: m.api, gpu: m.gpu });
  }, []);

  const request = useCallback(() => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(() => draw());
  }, [draw]);

  // create / destroy the GL renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const res = RayMarcher.create(canvas);
    if ('failure' in res) {
      console.error(`[FractalForge 3D] WebGL ${res.failure.reason}:`, res.failure.log);
      cbRef.current.onFailure(res.failure);
      return undefined;
    }
    marcherRef.current = res.marcher;
    const lost = (e: Event) => {
      e.preventDefault();
      console.error('[FractalForge 3D] WebGL context lost');
      cbRef.current.onFailure({ reason: 'lost', log: 'webglcontextlost' });
    };
    canvas.addEventListener('webglcontextlost', lost);
    const ro = new ResizeObserver(() => request());
    ro.observe(canvas);
    request();
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      ro.disconnect();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      res.marcher.dispose();
      marcherRef.current = null;
    };
  }, [request]);

  // re-render whenever the scene changes
  useEffect(() => {
    request();
  }, [uniforms, settings.renderScale, settings.adaptive, request]);

  const handlers = useOrbitInput(
    canvasRef,
    settings,
    (c, active) => {
      if (active && !interactingRef.current) {
        interactingRef.current = true;
        setInteracting(true);
      }
      onCamera(c);
    },
    onReset,
    () => {
      interactingRef.current = false;
      setInteracting(false);
      request();
    }
  );

  useImperativeHandle(
    ref,
    () => ({
      canvas: () => canvasRef.current,
      snapshot: () =>
        new Promise<Blob | null>((resolve) => {
          const canvas = canvasRef.current;
          if (!canvas || !marcherRef.current) {
            resolve(null);
            return;
          }
          if (rafRef.current) cancelAnimationFrame(rafRef.current);
          draw(true);
          canvas.toBlob((b) => resolve(b), 'image/png');
        })
    }),
    [draw]
  );

  return (
    <canvas
      ref={canvasRef}
      tabIndex={0}
      role="img"
      aria-label={ariaLabel}
      className={`absolute inset-0 h-full w-full touch-none outline-none ${interacting ? 'cursor-grabbing' : 'cursor-grab'}`}
      {...handlers}
    />
  );
});

export default GpuViewport;
