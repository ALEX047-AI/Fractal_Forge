/** FractalForge UI kit (ported from the approved Base44 design). */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { ChevronDown, X, type LucideIcon } from 'lucide-react';
import { cn } from '../lib/cn';
import { FFContext } from '../lib/store';

// Re-exported for modules outside this package's refactor scope that still import it from here.
// eslint-disable-next-line react-refresh/only-export-components
export { cn };

const VARIANTS = {
  primary: 'bg-ff-accent text-white hover:opacity-90 border border-transparent',
  ghost: 'bg-transparent text-ff-dim hover:text-ff-ink hover:bg-ff-raise border border-transparent',
  outline: 'bg-ff-panel text-ff-ink border border-ff-line hover:bg-ff-raise',
  subtle: 'bg-ff-raise text-ff-ink border border-ff-line/60 hover:border-ff-line',
  danger: 'bg-ff-err/15 text-ff-err border border-ff-err/40 hover:bg-ff-err/25',
  cyan: 'bg-ff-cyan/15 text-ff-cyan border border-ff-cyan/40 hover:bg-ff-cyan/25'
} as const;
const SIZES = {
  xs: 'h-6 px-2 text-[11px] gap-1',
  sm: 'h-7 px-2.5 text-[11.5px] gap-1.5',
  md: 'h-8 px-3 text-[12px] gap-1.5'
} as const;

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  icon?: LucideIcon;
};

export function Button({
  children,
  variant = 'outline',
  size = 'sm',
  className = '',
  type = 'button',
  icon: Icon,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center whitespace-nowrap rounded-[3px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
        VARIANTS[variant],
        SIZES[size],
        className
      )}
      {...rest}
    >
      {Icon ? <Icon size={13} strokeWidth={1.8} aria-hidden /> : null}
      {children}
    </button>
  );
}

type IconButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  size?: number;
};

export function IconButton({ icon: Icon, label, active, className = '', size = 14, ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active === undefined ? undefined : active}
      className={cn(
        'inline-flex h-7 w-7 items-center justify-center rounded-[3px] border transition-colors disabled:cursor-not-allowed disabled:opacity-30',
        active
          ? 'border-ff-accent/60 bg-ff-accent/15 text-ff-accent'
          : 'border-transparent text-ff-dim hover:bg-ff-raise hover:text-ff-ink',
        className
      )}
      {...rest}
    >
      <Icon size={size} strokeWidth={1.8} aria-hidden />
    </button>
  );
}

export function Panel({
  children,
  className = '',
  title,
  actions,
  dense
}: {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
  actions?: React.ReactNode;
  dense?: boolean;
}) {
  return (
    <section className={cn('border border-ff-line bg-ff-panel', className)}>
      {title || actions ? (
        <header className="flex h-8 items-center justify-between gap-2 border-b border-ff-line px-2.5">
          <h3 className="truncate text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">{title}</h3>
          <div className="flex items-center gap-1">{actions}</div>
        </header>
      ) : null}
      <div className={dense ? '' : 'p-2.5'}>{children}</div>
    </section>
  );
}

export type ChipTone = 'neutral' | 'accent' | 'cyan' | 'ok' | 'warn' | 'err';
export function Chip({
  children,
  tone = 'neutral',
  className = '',
  title
}: {
  children: React.ReactNode;
  tone?: ChipTone;
  className?: string;
  title?: string;
}) {
  const tones: Record<ChipTone, string> = {
    neutral: 'border-ff-line bg-ff-raise text-ff-dim',
    accent: 'border-ff-accent/45 bg-ff-accent/15 text-ff-accent',
    cyan: 'border-ff-cyan/45 bg-ff-cyan/12 text-ff-cyan',
    ok: 'border-ff-ok/45 bg-ff-ok/12 text-ff-ok',
    warn: 'border-ff-warn/45 bg-ff-warn/12 text-ff-warn',
    err: 'border-ff-err/45 bg-ff-err/12 text-ff-err'
  };
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-[1px] text-[10.5px] font-medium',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
  htmlFor
}: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  htmlFor?: string;
}) {
  return (
    <label htmlFor={htmlFor} className="block">
      <span className="mb-1 flex items-baseline justify-between gap-2">
        <span className="text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{label}</span>
        {hint !== undefined ? <span className="font-mono text-[10px] text-ff-mute/80">{hint}</span> : null}
      </span>
      {children}
    </label>
  );
}

export const inputBase =
  'w-full rounded-[3px] border border-ff-line bg-ff-bg px-2 py-1 text-[11.5px] text-ff-ink placeholder:text-ff-mute focus:border-ff-accent/70 focus:outline-none disabled:opacity-50';

export function TextInput({
  className = '',
  mono,
  ...rest
}: React.InputHTMLAttributes<HTMLInputElement> & { mono?: boolean }) {
  return <input className={cn(inputBase, mono && 'font-mono', className)} {...rest} />;
}

/**
 * Numeric input that keeps a local draft while typing and commits only valid,
 * clamped finite numbers (on blur / Enter). Invalid text is shown in red.
 */
export function NumberInput({
  value,
  onChange,
  step = 1,
  min,
  max,
  integer,
  className = '',
  disabled,
  ariaLabel
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  integer?: boolean;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const [draft, setDraft] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setDraft(String(value));
  }, [value, focused]);
  const parsed = Number(draft);
  const valid =
    draft.trim() !== '' &&
    Number.isFinite(parsed) &&
    (!integer || Number.isInteger(parsed)) &&
    (min === undefined || parsed >= min) &&
    (max === undefined || parsed <= max);
  const commit = () => {
    if (valid && parsed !== value) onChange(parsed);
    else if (!valid) setDraft(String(value));
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      aria-invalid={!valid}
      disabled={disabled}
      value={draft}
      step={step}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        commit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const base = Number.isFinite(parsed) ? parsed : value;
          let next = base + (e.key === 'ArrowUp' ? step : -step);
          if (min !== undefined) next = Math.max(min, next);
          if (max !== undefined) next = Math.min(max, next);
          next = integer ? Math.round(next) : +next.toPrecision(12);
          setDraft(String(next));
          onChange(next);
        }
      }}
      onChange={(e) => setDraft(e.target.value)}
      className={cn(inputBase, 'font-mono tabular-nums', !valid && 'border-ff-err/70 text-ff-err', className)}
    />
  );
}

export function Select<T extends string>({
  value,
  onChange,
  options,
  className = '',
  ariaLabel,
  disabled
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div className={cn('relative', className)}>
      <select
        aria-label={ariaLabel}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={cn(inputBase, 'appearance-none pr-6')}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <ChevronDown
        size={12}
        className="pointer-events-none absolute right-1.5 top-1/2 -translate-y-1/2 text-ff-mute"
        aria-hidden
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  disabled
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative h-[16px] w-[30px] shrink-0 rounded-full border transition-colors disabled:opacity-40',
        checked ? 'border-ff-accent/70 bg-ff-accent/70' : 'border-ff-line bg-ff-raise'
      )}
    >
      <span
        className={cn(
          'absolute top-[1.5px] h-[11px] w-[11px] rounded-full bg-ff-ink transition-all',
          checked ? 'left-[16px]' : 'left-[2px]'
        )}
      />
    </button>
  );
}

export function Slider({
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  label,
  disabled
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  onCommit?: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <input
      type="range"
      aria-label={label}
      value={value}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      onPointerUp={onCommit}
      onKeyUp={onCommit}
      className="h-[14px] w-full cursor-pointer appearance-none bg-transparent disabled:opacity-40"
    />
  );
}

export function Progress({
  value,
  tone = 'accent',
  className = ''
}: {
  value: number;
  tone?: 'accent' | 'cyan' | 'ok';
  className?: string;
}) {
  const tones = { accent: 'bg-ff-accent', cyan: 'bg-ff-cyan', ok: 'bg-ff-ok' };
  return (
    <div
      className={cn('h-[3px] w-full overflow-hidden rounded-full bg-ff-line/70', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <div
        className={cn('h-full transition-[width] duration-150', tones[tone])}
        style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }}
      />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  icon: Icon
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      {Icon ? (
        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-ff-line bg-ff-raise text-ff-mute">
          <Icon size={16} />
        </span>
      ) : null}
      <p className="text-[12.5px] font-medium text-ff-ink">{title}</p>
      {description ? <p className="max-w-[46ch] text-[11.5px] text-ff-mute">{description}</p> : null}
      {action}
    </div>
  );
}

// Open modals, innermost last: only the top one reacts to Escape and owns the focus trap.
const modalStack: symbol[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  width = 'max-w-2xl'
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  width?: string;
}) {
  const ff = useContext(FFContext);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const id = Symbol('modal');
    modalStack.push(id);
    const isTop = () => modalStack[modalStack.length - 1] === id;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    // Focus the first field (or the dialog itself) unless a child already took focus via autoFocus.
    if (dialog && !dialog.contains(document.activeElement)) {
      const first = dialog.querySelector<HTMLElement>('[data-autofocus], input, select, textarea');
      (first ?? dialog).focus();
    }
    const onKey = (e: KeyboardEvent) => {
      if (!isTop()) return;
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialog) return;
      const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (el) => el.offsetParent !== null
      );
      if (!items.length) {
        e.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const at = modalStack.indexOf(id);
      if (at >= 0) modalStack.splice(at, 1);
      if (previous?.isConnected) previous.focus();
    };
  }, [open]);

  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center overflow-y-auto bg-black/60 p-6 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={cn(
          'ff-slide relative my-auto w-full border border-ff-line bg-ff-panel shadow-2xl outline-none',
          width
        )}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="flex items-start justify-between gap-4 border-b border-ff-line px-3.5 py-2.5">
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold text-ff-ink">{title}</h2>
            {subtitle ? <p className="mt-0.5 text-[11px] text-ff-mute">{subtitle}</p> : null}
          </div>
          <IconButton icon={X} label={ff ? ff.t('common.close') : 'Close'} onClick={onClose} />
        </header>
        <div className="ff-scroll max-h-[72vh] overflow-y-auto px-3.5 py-3">{children}</div>
        {footer ? (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-ff-line px-3.5 py-2.5">
            {footer}
          </footer>
        ) : null}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string }[];
}) {
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b border-ff-line" role="tablist">
      {items.map((it) => (
        <button
          key={it.value}
          type="button"
          role="tab"
          aria-selected={value === it.value}
          onClick={() => onChange(it.value)}
          className={cn(
            '-mb-px border-b-2 px-2.5 py-1.5 text-[11.5px] transition-colors',
            value === it.value ? 'border-ff-accent text-ff-ink' : 'border-transparent text-ff-mute hover:text-ff-dim'
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function KeyValue({
  label,
  value,
  mono = true
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ff-line/50 py-1 last:border-0">
      <span className="text-[11px] text-ff-mute">{label}</span>
      <span className={cn('text-right text-[11.5px] text-ff-ink', mono && 'font-mono tabular-nums')}>{value}</span>
    </div>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center justify-between gap-2">
      <h4 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">{children}</h4>
      {right}
    </div>
  );
}

function useOutsideClose<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onCloseRef.current();
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);
  return ref;
}

export interface MenuItem {
  label?: string;
  icon?: LucideIcon;
  hint?: string;
  onClick?: () => void;
  disabled?: boolean;
  separator?: boolean;
}

export function Menu({
  label,
  icon: Icon,
  items,
  align = 'left'
}: {
  label: string;
  icon?: LucideIcon;
  items: MenuItem[];
  align?: 'left' | 'right';
}) {
  const [open, setOpen] = useState(false);
  const ref = useOutsideClose<HTMLDivElement>(() => setOpen(false));
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuItems = () =>
    Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? []);
  // Keyboard support: arrows move between items, Escape closes and returns focus to the trigger.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    if (!open) {
      setOpen(true);
      requestAnimationFrame(() => menuItems()[0]?.focus());
      return;
    }
    const list = menuItems();
    const at = list.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'ArrowDown' ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
    list[next]?.focus();
  };
  return (
    <div className="relative" ref={ref} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'inline-flex h-7 items-center gap-1.5 rounded-[3px] px-2 text-[11.5px] transition-colors',
          open ? 'bg-ff-raise text-ff-ink' : 'text-ff-dim hover:bg-ff-raise hover:text-ff-ink'
        )}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {Icon ? <Icon size={13} /> : null}
        {label}
        <ChevronDown size={11} />
      </button>
      {open ? (
        <div
          role="menu"
          className={cn(
            'ff-fade absolute top-[30px] z-50 min-w-[220px] border border-ff-line bg-ff-panel py-1 shadow-xl',
            align === 'right' ? 'right-0' : 'left-0'
          )}
        >
          {items.map((item, i) =>
            item.separator ? (
              <div key={`sep-${i}`} className="my-1 border-t border-ff-line" />
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
                className="flex w-full items-center justify-between gap-6 px-2.5 py-1.5 text-left text-[11.5px] text-ff-dim transition-colors hover:bg-ff-raise hover:text-ff-ink disabled:opacity-40"
              >
                <span className="flex items-center gap-2">
                  {item.icon ? <item.icon size={12} /> : null}
                  {item.label}
                </span>
                {item.hint ? <span className="font-mono text-[10px] text-ff-mute">{item.hint}</span> : null}
              </button>
            )
          )}
        </div>
      ) : null}
    </div>
  );
}

/** Compact two-column stat line used in inspectors. */
export function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'ok' | 'warn' | 'err' }) {
  return (
    <div className="flex flex-col gap-0.5 border border-ff-line bg-ff-bg/60 px-2 py-1.5">
      <span className="text-[9.5px] uppercase tracking-[0.08em] text-ff-mute">{label}</span>
      <span
        className={cn(
          'font-mono text-[13px] tabular-nums',
          tone === 'ok'
            ? 'text-ff-ok'
            : tone === 'warn'
              ? 'text-ff-warn'
              : tone === 'err'
                ? 'text-ff-err'
                : 'text-ff-ink'
        )}
      >
        {value}
      </span>
    </div>
  );
}

/** Inline error/warning/info box. */
export function Note({
  tone = 'info',
  children
}: {
  tone?: 'info' | 'warn' | 'err' | 'ok';
  children: React.ReactNode;
}) {
  const tones = {
    info: 'border-ff-line bg-ff-raise/60 text-ff-dim',
    ok: 'border-ff-ok/40 bg-ff-ok/10 text-ff-ok',
    warn: 'border-ff-warn/40 bg-ff-warn/10 text-ff-warn',
    err: 'border-ff-err/40 bg-ff-err/10 text-ff-err'
  };
  return (
    <div
      role={tone === 'err' ? 'alert' : undefined}
      className={cn('border px-2 py-1.5 text-[11px] leading-relaxed', tones[tone])}
    >
      {children}
    </div>
  );
}
