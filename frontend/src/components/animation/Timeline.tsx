/**
 * Timeline editor: time ruler, keyframe track (diamonds + easing segments),
 * a zoom curve lane and a scrubbable playhead.
 */
import { Diamond, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Easing, Keyframe } from '../../api/types';
import { REFERENCE_SPAN } from '../../lib/view';
import { cn } from '../../lib/cn';
import { rulerLabel, rulerTicks, spanAt } from './timelineMath';
import type { Translate } from '../../lib/i18n';

type T = Translate;

interface Props {
  keyframes: Keyframe[];
  duration: number;
  fps: number;
  time: number;
  selected: number;
  t: T;
  onSeek: (time: number) => void;
  onScrub?: (active: boolean) => void;
  onSelect: (index: number) => void;
  onMove: (index: number, time: number) => void;
  onMoveEnd?: () => void;
  onDelete: (index: number) => void;
  onAddAt: (time: number) => void;
}

const HEAD = 116;
const EASING_COLOR: Record<Easing, string> = {
  linear: 'rgb(var(--ff-dim) / 0.35)',
  'ease-in': 'rgb(var(--ff-accent) / 0.35)',
  'ease-out': 'rgb(var(--ff-accent) / 0.35)',
  'ease-in-out': 'rgb(var(--ff-cyan) / 0.3)',
  hold: 'rgb(var(--ff-warn) / 0.3)'
};

export default function Timeline({
  keyframes,
  duration,
  fps,
  time,
  selected,
  t,
  onSeek,
  onScrub,
  onSelect,
  onMove,
  onMoveEnd,
  onDelete,
  onAddAt
}: Props) {
  const areaRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(600);
  const dragRef = useRef<{ index: number; pointer: number } | null>(null);

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => setWidth(Math.max(80, el.getBoundingClientRect().width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lastKf = keyframes.length ? keyframes[keyframes.length - 1].time : 0;
  const range = Math.max(duration, lastKf, 0.1);
  // 8 px inset on both sides so diamonds at 0 and at the end stay fully visible
  const INSET = 8;
  const inner = Math.max(1, width - 2 * INSET);
  const x = useCallback((tm: number) => INSET + (tm / range) * inner, [range, inner]);
  const timeAt = (clientX: number) => {
    const r = areaRef.current?.getBoundingClientRect();
    if (!r) return 0;
    return Math.max(0, Math.min(range, ((clientX - r.left - INSET) / inner) * range));
  };
  const ruler = useMemo(() => rulerTicks(range, inner), [range, inner]);

  // zoom curve (log10 of the magnification relative to the reference span)
  const curve = useMemo(() => {
    if (keyframes.length < 1) return null;
    const n = Math.min(240, Math.max(24, Math.round(width / 4)));
    const vals: number[] = [];
    for (let i = 0; i <= n; i += 1) {
      const s = spanAt(keyframes, (range * i) / n);
      vals.push(s ? Math.log10(REFERENCE_SPAN / s) : 0);
    }
    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const H = 30;
    const flat = hi - lo < 1e-9;
    const pts = vals.map(
      (v, i) =>
        `${x((range * i) / n).toFixed(1)},${(flat ? H / 2 : H - 3 - ((v - lo) / (hi - lo)) * (H - 6)).toFixed(1)}`
    );
    return { d: `M${pts.join(' L')}`, lo, hi, H };
  }, [keyframes, range, width, x]);

  const scrubStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    onScrub?.(true);
    onSeek(timeAt(e.clientX));
  };
  const scrubMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) onSeek(timeAt(e.clientX));
  };
  const scrubEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      onScrub?.(false);
    }
  };

  const playX = x(Math.min(time, range));

  return (
    <div
      className="select-none outline-none"
      tabIndex={0}
      aria-label={t('anim.timeline.aria')}
      onKeyDown={(e) => {
        if ((e.key === 'Delete' || e.key === 'Backspace') && selected >= 0) {
          e.preventDefault();
          onDelete(selected);
        }
      }}
    >
      <div className="flex">
        {/* lane headers */}
        <div className="shrink-0 border-r border-ff-line" style={{ width: HEAD }}>
          <div className="flex h-[22px] items-center border-b border-ff-line px-2 font-mono text-[9.5px] text-ff-mute">
            {fps} fps
          </div>
          <div className="flex h-[34px] items-center gap-1.5 border-b border-ff-line/60 px-2 text-[10.5px] text-ff-dim">
            <Diamond size={10} className="text-ff-accent" aria-hidden /> {t('anim.lane.keys')}
            <span className="ml-auto font-mono text-[9.5px] text-ff-mute">{keyframes.length}</span>
          </div>
          <div
            className="flex h-[30px] items-center gap-1.5 border-b border-ff-line/60 px-2 text-[10.5px] text-ff-dim"
            title={t('anim.lane.zoomHint')}
          >
            <Search size={10} className="text-ff-cyan" aria-hidden /> {t('anim.lane.zoom')}
          </div>
        </div>

        {/* time area */}
        <div ref={areaRef} className="relative min-w-0 flex-1 overflow-hidden">
          {/* ruler */}
          <div
            className="relative h-[22px] cursor-ew-resize border-b border-ff-line bg-ff-bg/40"
            onPointerDown={scrubStart}
            onPointerMove={scrubMove}
            onPointerUp={scrubEnd}
            onPointerCancel={scrubEnd}
            role="slider"
            aria-label={t('anim.playhead')}
            aria-valuemin={0}
            aria-valuemax={range}
            aria-valuenow={+time.toFixed(3)}
          >
            {ruler.ticks.map((tk) => (
              <div key={tk.t} className="absolute bottom-0" style={{ left: x(tk.t) }}>
                <div className={cn('w-px', tk.major ? 'h-[9px] bg-ff-mute/70' : 'h-[4px] bg-ff-line')} />
                {tk.major ? (
                  <span className="absolute -top-[13px] left-[3px] whitespace-nowrap font-mono text-[9px] text-ff-mute">
                    {rulerLabel(tk.t)}
                  </span>
                ) : null}
              </div>
            ))}
          </div>

          {/* keyframe lane */}
          <div
            className="relative h-[34px] border-b border-ff-line/60"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget && e.button === 0) {
                onSelect(-1);
                scrubStart(e);
              }
            }}
            onPointerMove={scrubMove}
            onPointerUp={scrubEnd}
            onPointerCancel={scrubEnd}
            onDoubleClick={(e) => {
              if (e.target === e.currentTarget) onAddAt(timeAt(e.clientX));
            }}
            title={t('anim.lane.keysHint')}
          >
            {keyframes.slice(1).map((k, i) => {
              const a = keyframes[i];
              return (
                <div
                  key={`seg-${i}`}
                  className="pointer-events-none absolute top-[12px] h-[10px] border-y border-ff-line/40"
                  style={{
                    left: x(a.time),
                    width: Math.max(0, x(k.time) - x(a.time)),
                    background: EASING_COLOR[k.easing]
                  }}
                >
                  {x(k.time) - x(a.time) > 70 ? (
                    <span className="absolute inset-0 flex items-center justify-center truncate font-mono text-[8.5px] text-ff-ink/70">
                      {t(`anim.easing.${k.easing}`)}
                    </span>
                  ) : null}
                </div>
              );
            })}
            {keyframes.map((k, i) => (
              <button
                key={`kf-${i}`}
                type="button"
                aria-label={t('anim.kfAria', { n: i + 1, time: k.time.toFixed(3) })}
                aria-pressed={i === selected}
                title={`#${i + 1} · ${k.time.toFixed(3)} s · ${t(`anim.easing.${k.easing}`)}`}
                className={cn(
                  'absolute top-1/2 h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize border outline-none focus-visible:ring-1 focus-visible:ring-ff-ink',
                  i === selected
                    ? 'z-10 border-ff-ink bg-ff-cyan'
                    : 'border-ff-accent bg-ff-accent/80 hover:bg-ff-accent',
                  k.time > duration + 1e-9 && 'opacity-50'
                )}
                style={{ left: x(k.time) }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onSelect(i);
                  dragRef.current = { index: i, pointer: e.pointerId };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const d = dragRef.current;
                  if (d?.pointer !== e.pointerId) return;
                  onMove(d.index, timeAt(e.clientX));
                }}
                onPointerUp={(e) => {
                  if (dragRef.current) {
                    dragRef.current = null;
                    e.currentTarget.releasePointerCapture(e.pointerId);
                    onMoveEnd?.();
                  }
                }}
                onDoubleClick={(e) => e.stopPropagation()}
              />
            ))}
          </div>

          {/* zoom curve lane */}
          <div className="relative h-[30px] border-b border-ff-line/60">
            {curve ? (
              <svg width={width} height={curve.H} className="absolute inset-0" aria-hidden>
                <path d={curve.d} fill="none" stroke="rgb(var(--ff-cyan))" strokeWidth="1.2" />
              </svg>
            ) : null}
            {curve && curve.hi - curve.lo > 1e-9 ? (
              <span className="pointer-events-none absolute right-1 top-0 font-mono text-[8.5px] text-ff-mute">
                10^{curve.lo.toFixed(1)}…10^{curve.hi.toFixed(1)}×
              </span>
            ) : null}
          </div>

          {/* beyond-duration shade */}
          {range > duration ? (
            <div
              className="pointer-events-none absolute bottom-0 top-[22px] bg-ff-err/10"
              style={{ left: x(duration), right: 0 }}
              title={t('anim.beyond')}
            />
          ) : null}

          {/* playhead */}
          <div className="pointer-events-none absolute bottom-0 top-0 z-20" style={{ left: playX }}>
            <div className="absolute -left-[5px] top-0 h-0 w-0 border-x-[5px] border-t-[7px] border-x-transparent border-t-ff-cyan" />
            <div className="absolute left-0 top-0 h-full w-px bg-ff-cyan" />
          </div>
        </div>
      </div>
    </div>
  );
}
