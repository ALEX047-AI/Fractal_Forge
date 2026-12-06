/**
 * Interactive 2D fractal viewport.
 *
 * - progressive rendering: a low-resolution pass first, then full resolution;
 * - every parameter change aborts the in-flight request (the server cancels the
 *   computation when the client disconnects), so a stale image is never shown
 *   for newer parameters;
 * - while the new image is computed, the previous one is transformed with CSS
 *   (translate/scale) to follow pan and zoom instantly;
 * - wheel zoom around the cursor, drag to pan, double-click zoom, keyboard;
 * - optional browser GPU path (computeMode auto/gpu): escape-time families are
 *   drawn by WebGL with the server formulas and palette LUT; any GPU failure
 *   falls back to the server automatically.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Loader2 } from 'lucide-react';
import { errorText, isAbort, renderImage } from '../api/client';
import type { ColorParams, FractalParams, RenderStats } from '../api/types';
import { renderRequest, useFF } from '../lib/store';
import {
  centerToScreen,
  DEEP_FAMILIES,
  hasHp,
  minSpanFor,
  panBy,
  planeToScreen,
  precisionOk,
  screenToPlane,
  zoomAt,
  type ViewLike
} from '../lib/view';
import { cn } from '../lib/cn';
import type { ComputeMode } from './gpu2d/engine';
import { useGpu2d, type GpuEngineInfo } from './gpu2d/useGpu2d';

interface Props {
  params: FractalParams;
  color: ColorParams;
  /** Live view updates (record=false) and committed ones (record=true). */
  onView?: (view: ViewLike, record: boolean) => void;
  onStats?: (s: RenderStats | null, ms: number) => void;
  onError?: (message: string | null) => void;
  interactive?: boolean;
  reportStatus?: boolean;
  supersample?: number;
  previewScale?: number;
  maxPixels?: number;
  className?: string;
  showAxes?: boolean;
  children?: ReactNode;
  /** receives the object URL of the image currently on screen (CPU path) */
  imageRef?: RefObject<string | null>;
  onPointerPlane?: (pt: { x: number; y: number } | null) => void;
  onPick?: (pt: { x: number; y: number }) => void;
  /** 2D compute engine: 'cpu' (default, server) or the browser GPU ('gpu' / 'auto'). */
  computeMode?: ComputeMode;
  /** engine used for the current view and why (GPU / CPU + reason) */
  onEngine?: (info: GpuEngineInfo) => void;
}

interface Shown {
  url: string;
  view: ViewLike;
  w: number;
  h: number;
}

const viewOf = (p: FractalParams): ViewLike => {
  const v: ViewLike = { center_x: p.center_x, center_y: p.center_y, span: p.span, rotation: p.rotation };
  if (hasHp(p)) {
    v.center_x_hp = p.center_x_hp;
    v.center_y_hp = p.center_y_hp;
  }
  return v;
};

export default function FractalCanvas({
  params,
  color,
  onView,
  onStats,
  onError,
  interactive = true,
  reportStatus = false,
  supersample = 1,
  previewScale = 0.25,
  maxPixels = 2_400_000,
  className,
  showAxes,
  children,
  imageRef,
  onPointerPlane,
  onPick,
  computeMode = 'cpu',
  onEngine
}: Props) {
  const { setStatus, t, notify } = useFF();
  const boxRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [shown, setShown] = useState<Shown | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);
  const urls = useRef<Set<string>>(new Set());
  const shownUrl = useRef<string | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const live = useRef<FractalParams>(params);
  live.current = params;

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.max(1, Math.round(r.width)), h: Math.max(1, Math.round(r.height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // device pixels for the full pass (bounded)
  const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
  let fullW = Math.round(size.w * dpr);
  let fullH = Math.round(size.h * dpr);
  const k = Math.sqrt(Math.min(1, maxPixels / Math.max(1, fullW * fullH * supersample * supersample)));
  fullW = Math.max(8, Math.round(fullW * k));
  fullH = Math.max(8, Math.round(fullH * k));

  const key = JSON.stringify(renderRequest(params, color, fullW, fullH, supersample));

  const gpu = useGpu2d({
    mode: computeMode,
    params,
    color,
    width: fullW,
    height: fullH,
    supersample,
    lostMessage: t('gpu.lost'),
    onFrame: (ms, info) => {
      setError(null);
      onError?.(null);
      onStats?.(null, ms);
      if (reportStatus) {
        setStatus({
          render: 'done',
          time: ms,
          progress: 1,
          width: fullW,
          height: fullH,
          engine: t('gpu.engineGpu', { api: info.api === 'webgl1' ? 'WebGL1' : 'WebGL2' }),
          precisionOk: !info.lowPrecision
        });
      }
    },
    onFail: (msg) => notify(t('gpu.failed', { why: msg }), 'warn')
  });
  const useGpu = gpu.active;
  const engineSig = JSON.stringify([gpu.choice, gpu.failure, gpu.info.api]);
  useEffect(() => {
    onEngine?.(gpu.info);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineSig]);

  useEffect(() => {
    if (useGpu) {
      setBusy(false);
      return undefined;
    }
    if (size.w < 8 || size.h < 8) return undefined;
    const id = ++seq.current;
    const ctrl = new AbortController();
    const started = performance.now();
    const view = viewOf(params);
    setBusy(true);
    if (reportStatus) setStatus({ render: 'rendering', width: fullW, height: fullH, progress: 0 });

    const accept = (url: string, w: number, h: number) => {
      if (id !== seq.current) {
        URL.revokeObjectURL(url);
        return false;
      }
      urls.current.add(url);
      const old = shownUrl.current;
      shownUrl.current = url;
      if (old && old !== url) {
        // Keep the previous image alive briefly: the <img> may still be decoding the new one.
        setTimeout(() => {
          URL.revokeObjectURL(old);
          urls.current.delete(old);
        }, 1500);
      }
      setShown({ url, view, w, h });
      if (imageRef) imageRef.current = url;
      return true;
    };

    const run = async () => {
      try {
        const pw = Math.max(8, Math.round(fullW * previewScale));
        const ph = Math.max(8, Math.round(fullH * previewScale));
        if (previewScale < 1 && fullW * fullH > 120_000) {
          const pre = await renderImage(renderRequest(params, color, pw, ph, 1), ctrl.signal);
          accept(pre.url, pw, ph);
          if (reportStatus) setStatus({ progress: 0.25 });
        }
        const res = await renderImage(renderRequest(params, color, fullW, fullH, supersample), ctrl.signal);
        if (!accept(res.url, fullW, fullH)) return;
        const ms = performance.now() - started;
        setError(null);
        onError?.(null);
        onStats?.(res.stats, ms);
        if (reportStatus) {
          setStatus({
            render: 'done',
            time: res.stats?.compute_ms ?? ms,
            progress: 1,
            engine: res.stats?.cached
              ? 'cache'
              : res.stats?.kind === 'escape' || res.stats?.kind === 'newton' || res.stats?.kind === 'lyapunov'
                ? 'CPU · JIT/NumPy'
                : 'CPU · NumPy',
            precisionOk: res.stats?.precision_ok ?? true
          });
        }
      } catch (e) {
        if (isAbort(e)) return;
        if (id !== seq.current) return;
        const msg = errorText(e);
        setError(msg);
        onError?.(msg);
        if (reportStatus) setStatus({ render: 'error', progress: 0 });
      } finally {
        if (id === seq.current) setBusy(false);
      }
    };
    // short debounce: a drag or wheel burst produces many views, only the last one is rendered
    const timer = setTimeout(() => void run(), 35);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // `key` encodes params, colour and output size; the callbacks are read at completion time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size.w, size.h, useGpu]);

  useEffect(() => {
    const owned = urls.current;
    return () => {
      owned.forEach((u) => URL.revokeObjectURL(u));
      owned.clear();
      if (wheelTimer.current) clearTimeout(wheelTimer.current);
    };
  }, []);

  // ---------------------------------------------------------------- interaction
  const emit = useCallback((v: ViewLike, record: boolean) => onView?.(v, record), [onView]);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = boxRef.current?.getBoundingClientRect();
    return { px: e.clientX - (r?.left ?? 0), py: e.clientY - (r?.top ?? 0) };
  };

  const onWheel = useCallback(
    (e: WheelEvent) => {
      if (!interactive || !onView) return;
      e.preventDefault();
      const { px, py } = local(e);
      const factor = Math.pow(1.0018, -e.deltaY * (e.deltaMode === 1 ? 33 : 1));
      const next = zoomAt(viewOf(live.current), factor, px, py, size.w, size.h, minSpanFor(live.current.fractal));
      emit(next, false);
      if (wheelTimer.current) clearTimeout(wheelTimer.current);
      wheelTimer.current = setTimeout(() => emit(viewOf(live.current), true), 450);
    },
    [interactive, onView, size.w, size.h, emit]
  );

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onWheel]);

  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive || e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const { px, py } = local(e);
    const pt = screenToPlane(viewOf(live.current), px, py, size.w, size.h);
    onPointerPlane?.(pt);
    if (reportStatus) setStatus({ coords: pt });
    if (!drag.current || !onView) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    if (!drag.current.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
    drag.current = { x: e.clientX, y: e.clientY, moved: true };
    emit(panBy(viewOf(live.current), dx, dy, size.w), false);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.moved) emit(viewOf(live.current), true);
    else if (onPick) {
      const { px, py } = local(e);
      onPick(screenToPlane(viewOf(live.current), px, py, size.w, size.h));
    }
  };
  const onDoubleClick = (e: React.MouseEvent) => {
    if (!interactive || !onView) return;
    const { px, py } = local(e);
    emit(
      zoomAt(viewOf(live.current), e.shiftKey ? 0.5 : 2, px, py, size.w, size.h, minSpanFor(live.current.fractal)),
      true
    );
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!interactive || !onView) return;
    const v = viewOf(live.current);
    const step = size.w * 0.08;
    const ms = minSpanFor(live.current.fractal);
    const map: Partial<Record<string, () => ViewLike>> = {
      ArrowLeft: () => panBy(v, step, 0, size.w),
      ArrowRight: () => panBy(v, -step, 0, size.w),
      ArrowUp: () => panBy(v, 0, step, size.w),
      ArrowDown: () => panBy(v, 0, -step, size.w),
      '+': () => zoomAt(v, 1.5, size.w / 2, size.h / 2, size.w, size.h, ms),
      '=': () => zoomAt(v, 1.5, size.w / 2, size.h / 2, size.w, size.h, ms),
      '-': () => zoomAt(v, 1 / 1.5, size.w / 2, size.h / 2, size.w, size.h, ms)
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      emit(fn(), true);
    }
  };

  // CSS transform mapping the shown image to the current view (instant feedback)
  let transform = 'none';
  if (shown && size.w) {
    const cur = viewOf(params);
    const scale = shown.view.span / cur.span;
    const c = centerToScreen(cur, shown.view, size.w, size.h);
    const tx = c.px - size.w / 2;
    const ty = c.py - size.h / 2;
    if (Math.abs(scale - 1) > 1e-9 || Math.abs(tx) > 0.01 || Math.abs(ty) > 0.01) {
      transform = `translate(${tx}px, ${ty}px) scale(${scale})`;
    }
  }

  const precise = precisionOk(viewOf(params), fullW);
  const deep = !precise && hasHp(params) && DEEP_FAMILIES.includes(params.fractal);

  return (
    <div
      ref={boxRef}
      tabIndex={interactive ? 0 : -1}
      role={interactive ? 'application' : 'img'}
      aria-label={t('canvas.aria')}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (drag.current = null)}
      onPointerLeave={() => {
        onPointerPlane?.(null);
        if (reportStatus) setStatus({ coords: null });
      }}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
      className={cn(
        'relative h-full w-full select-none overflow-hidden bg-black outline-none',
        interactive && 'cursor-crosshair active:cursor-grabbing',
        className
      )}
      style={{ touchAction: 'none' }}
    >
      <canvas
        key={gpu.canvasKey}
        ref={gpu.canvasRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full"
        style={{ display: useGpu ? 'block' : 'none' }}
      />
      {shown && !useGpu ? (
        <img
          src={shown.url}
          alt={t('canvas.alt')}
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{ transform, transformOrigin: '50% 50%', imageRendering: shown.w < fullW ? 'pixelated' : 'auto' }}
        />
      ) : null}
      {showAxes ? <Axes view={viewOf(params)} w={size.w} h={size.h} /> : null}
      {busy ? (
        <div className="pointer-events-none absolute right-2 top-2 flex items-center gap-1.5 rounded-[3px] border border-ff-line bg-ff-panel/85 px-2 py-1 text-[10.5px] text-ff-cyan">
          <Loader2 size={11} className="animate-spin" /> {t('status.rendering')}
        </div>
      ) : null}
      {deep ? (
        <div
          data-testid="deep-badge"
          title={t('deep.badgeHint')}
          className="pointer-events-none absolute left-2 top-2 rounded-[3px] border border-ff-accent/60 bg-ff-panel/85 px-2 py-1 text-[10.5px] text-ff-ink"
        >
          {t('deep.badge')}
        </div>
      ) : !precise ? (
        <div className="pointer-events-none absolute left-2 top-2 rounded-[3px] border border-ff-warn/50 bg-ff-panel/85 px-2 py-1 text-[10.5px] text-ff-warn">
          {DEEP_FAMILIES.includes(params.fractal) ? t('status.precision') : t('deep.precisionOther')}
        </div>
      ) : useGpu && gpu.choice.lowPrecision ? (
        <div className="pointer-events-none absolute left-2 top-2 rounded-[3px] border border-ff-warn/50 bg-ff-panel/85 px-2 py-1 text-[10.5px] text-ff-warn">
          {t('gpu.lowPrecision')}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="absolute inset-x-6 bottom-6 border border-ff-err/50 bg-ff-panel/95 px-3 py-2 text-[11.5px] text-ff-err"
        >
          {error}
        </div>
      ) : null}
      {children}
    </div>
  );
}

function Axes({ view, w, h }: { view: ViewLike; w: number; h: number }) {
  if (!w || !h) return null;
  const origin = planeToScreen(view, 0, 0, w, h);
  return (
    <svg className="pointer-events-none absolute inset-0" width={w} height={h} aria-hidden>
      {origin.py >= 0 && origin.py <= h ? (
        <line x1={0} x2={w} y1={origin.py} y2={origin.py} stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" />
      ) : null}
      {origin.px >= 0 && origin.px <= w ? (
        <line y1={0} y2={h} x1={origin.px} x2={origin.px} stroke="rgba(255,255,255,0.35)" strokeDasharray="4 4" />
      ) : null}
      <text x={6} y={h - 8} fill="rgba(255,255,255,0.55)" fontSize={10} fontFamily="monospace">
        Re → Im ↑
      </text>
    </svg>
  );
}
