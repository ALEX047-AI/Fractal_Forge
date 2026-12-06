import React, { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import type { ColorParams, FractalParams } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button } from '../ui';

/** Observe the rendered size of an element (used for SVG overlays on top of FractalCanvas). */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const update = () => {
      const r = el.getBoundingClientRect();
      setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ...size };
}

/** Load a demo state into the main project and switch to the Studio. */
export function useOpenInStudio() {
  const { loadState, params } = useFF();
  const navigate = useNavigate();
  return useCallback(
    (p: FractalParams, c?: Partial<ColorParams>) => {
      // the user's custom formula is kept; everything else comes from the demo
      loadState({ ...p, formula: params.formula, formula_mode: params.formula_mode, formula_params: params.formula_params }, c);
      navigate('/studio');
    },
    [loadState, navigate, params.formula, params.formula_mode, params.formula_params]
  );
}

export function DemoPanel({ title, children, onOpen, actions }: {
  title: string; children: React.ReactNode; onOpen?: () => void; actions?: React.ReactNode;
}) {
  const { t } = useFF();
  return (
    <section className="border border-ff-line bg-ff-panel">
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-2 border-b border-ff-line px-2.5 py-1">
        <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">{title}</h3>
        <div className="flex items-center gap-1">
          {actions}
          {onOpen ? (
            <Button size="xs" variant="subtle" icon={ArrowUpRight} onClick={onOpen}>
              {t('common.openInStudio')}
            </Button>
          ) : null}
        </div>
      </header>
      <div className="p-2.5">{children}</div>
    </section>
  );
}

export function Segmented<T extends string | number>({ value, onChange, options, ariaLabel }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string; title?: string }[]; ariaLabel: string;
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex flex-wrap overflow-hidden rounded-[3px] border border-ff-line">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`h-6 border-r border-ff-line px-2 text-[11px] last:border-r-0 ${o.value === value ? 'bg-ff-accent/20 text-ff-ink' : 'bg-ff-bg text-ff-dim hover:bg-ff-raise'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
