/**
 * Fallback viewport: the same scene rendered by the server CPU sphere tracer.
 * The camera can still be orbited; a new frame is requested when the gesture
 * ends (debounced), the previous frame stays visible meanwhile.
 */
import { Loader2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Stop } from '../../api/types';
import type { CameraState } from './camera';
import type { Studio3DSettings } from './settings';
import { buildCpuRequest, fitCpuSize } from './uniforms';
import { useCpuRender, type CpuFrame } from './useCpuRender';
import { useOrbitInput } from './useOrbitInput';

interface Props {
  settings: Studio3DSettings;
  paletteId: string;
  stops: Stop[];
  cpuWidth: number;
  ariaLabel: string;
  t: (k: string, v?: Record<string, string | number>) => string;
  onCamera: (c: CameraState) => void;
  onReset: () => void;
  onFrame: (f: CpuFrame) => void;
}

export default function CpuViewport({
  settings,
  paletteId,
  stops,
  cpuWidth,
  ariaLabel,
  t,
  onCamera,
  onReset,
  onFrame
}: Props) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [aspect, setAspect] = useState(4 / 3);
  const [dragging, setDragging] = useState(false);
  const { frame, busy, error, render } = useCpuRender();

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) setAspect(+(r.width / r.height).toFixed(3));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const req = useMemo(() => {
    const { width, height } = fitCpuSize(aspect, cpuWidth);
    return buildCpuRequest(settings, paletteId, stops, width, height);
  }, [settings, paletteId, stops, aspect, cpuWidth]);
  const key = JSON.stringify(req);

  useEffect(() => {
    if (dragging) return undefined;
    const id = setTimeout(() => void render(req), 350);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, dragging, render]);

  const onFrameRef = useRef(onFrame);
  onFrameRef.current = onFrame;
  useEffect(() => {
    if (frame) onFrameRef.current(frame);
  }, [frame]);

  const handlers = useOrbitInput(
    boxRef,
    settings,
    (c, active) => {
      if (active) setDragging(true);
      onCamera(c);
    },
    onReset,
    () => setDragging(false)
  );

  return (
    <div
      ref={boxRef}
      tabIndex={0}
      role="img"
      aria-label={ariaLabel}
      className={`absolute inset-0 touch-none outline-none ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      style={{ background: settings.background }}
      {...handlers}
    >
      {frame ? (
        <img
          src={frame.url}
          alt=""
          draggable={false}
          className="pointer-events-none h-full w-full select-none object-contain"
        />
      ) : null}
      {busy ? (
        <div className="pointer-events-none absolute bottom-12 right-2 flex items-center gap-1.5 border border-ff-line bg-ff-bg/85 px-2 py-1 text-[10.5px] text-ff-dim">
          <Loader2 size={11} className="animate-spin" />
          {t('s3d.cpu.rendering', { w: req.width, h: req.height })}
        </div>
      ) : null}
      {error ? (
        <div
          role="alert"
          className="absolute inset-x-2 bottom-10 border border-ff-err/40 bg-ff-err/10 px-2 py-1.5 text-[11px] text-ff-err"
        >
          {t('s3d.cpu.error')}: {error}
        </div>
      ) : null}
    </div>
  );
}
