/**
 * Gradient bar with draggable colour stops.
 *
 * - pointer down on the bar adds a stop with the colour shown there and starts dragging it;
 * - pointer down on a handle selects and drags it (pointer capture keeps the drag on the bar);
 * - handles are focusable: ←/→ move by 0.01 (Shift: 0.1), Delete/Backspace removes.
 */
import React, { useRef } from 'react';
import type { Interpolation, Stop } from '../../api/types';
import { useFF } from '../../lib/store';
import { cn } from '../../lib/cn';
import { MAX_STOPS, addStop, gradientCss, moveStop, removeStop } from './gradient';

interface Props {
  stops: Stop[];
  interpolation: Interpolation;
  selected: number;
  onSelect: (index: number) => void;
  /** Live change (during a drag too). */
  onChange: (stops: Stop[], selected?: number) => void;
  /** Called when a drag ends (e.g. to re-sort stops). */
  onCommit?: () => void;
}

export default function GradientEditor({ stops, interpolation, selected, onSelect, onChange, onCommit }: Props) {
  const { t } = useFF();
  const barRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const latest = useRef(stops);
  latest.current = stops;

  const posOf = (clientX: number) => {
    const r = barRef.current?.getBoundingClientRect();
    return r ? (clientX - r.left) / Math.max(1, r.width) : 0;
  };

  const begin = (e: React.PointerEvent, index: number) => {
    dragging.current = index;
    try {
      barRef.current?.setPointerCapture(e.pointerId);
    } catch {
      /* capture is best-effort (e.g. synthetic events) */
    }
  };

  const onBarDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const res = addStop(latest.current, posOf(e.clientX), interpolation);
    if (!res) return;
    onChange(res.stops, res.index);
    onSelect(res.index);
    begin(e, res.index);
  };

  const onHandleDown = (e: React.PointerEvent, index: number) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    onSelect(index);
    begin(e, index);
  };

  const onMove = (e: React.PointerEvent) => {
    const i = dragging.current;
    if (i === null) return;
    const next = moveStop(latest.current, i, posOf(e.clientX));
    if (next !== latest.current) onChange(next, i);
  };

  const end = () => {
    if (dragging.current === null) return;
    dragging.current = null;
    onCommit?.();
  };

  const onHandleKey = (e: React.KeyboardEvent, index: number) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(
        moveStop(latest.current, index, latest.current[index].pos + (e.key === 'ArrowRight' ? step : -step)),
        index
      );
      onCommit?.();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      const res = removeStop(latest.current, index);
      if (res) {
        onChange(res.stops, res.index);
        onSelect(res.index);
      }
    }
  };

  const full = stops.length >= MAX_STOPS;

  return (
    <div className="select-none">
      <div
        ref={barRef}
        onPointerDown={onBarDown}
        onPointerMove={onMove}
        onPointerUp={end}
        onPointerCancel={end}
        title={full ? t('pstu.maxStops', { max: MAX_STOPS }) : t('pstu.barHint')}
        className={cn('relative h-12 border border-ff-line', full ? 'cursor-not-allowed' : 'cursor-copy')}
        style={{ background: gradientCss(stops, interpolation), touchAction: 'none' }}
      >
        {stops.map((stop, i) => (
          <button
            key={i}
            type="button"
            role="slider"
            aria-label={t('pstu.stopAria', { n: i + 1, color: stop.color })}
            aria-valuemin={0}
            aria-valuemax={1}
            aria-valuenow={stop.pos}
            aria-valuetext={`${(stop.pos * 100).toFixed(1)}%`}
            onPointerDown={(e) => onHandleDown(e, i)}
            onKeyDown={(e) => onHandleKey(e, i)}
            onFocus={() => onSelect(i)}
            className={cn(
              'absolute top-0 h-full w-[12px] -translate-x-1/2 cursor-ew-resize border-x outline-none focus-visible:ring-1 focus-visible:ring-ff-accent',
              selected === i ? 'z-10 border-white bg-white/15' : 'border-black/50 hover:bg-white/10'
            )}
            style={{ left: `${stop.pos * 100}%` }}
          >
            <span
              className={cn(
                'absolute -bottom-[9px] left-1/2 h-[9px] w-[9px] -translate-x-1/2 rotate-45 border',
                selected === i ? 'border-white' : 'border-ff-bg'
              )}
              style={{ background: stop.color }}
            />
          </button>
        ))}
      </div>
      <div className="mt-3 flex justify-between font-mono text-[9.5px] text-ff-mute">
        <span>0</span>
        <span>0.25</span>
        <span>0.5</span>
        <span>0.75</span>
        <span>1</span>
      </div>
    </div>
  );
}
