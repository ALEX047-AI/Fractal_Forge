import type React from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useFF } from '../../lib/store';
import { Button } from '../ui';

export function DemoPanel({
  title,
  children,
  onOpen,
  actions
}: {
  title: string;
  children: React.ReactNode;
  onOpen?: () => void;
  actions?: React.ReactNode;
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

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  ariaLabel
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; title?: string }[];
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap overflow-hidden rounded-[3px] border border-ff-line"
    >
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
