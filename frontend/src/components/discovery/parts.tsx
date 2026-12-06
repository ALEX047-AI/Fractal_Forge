/** Discovery building blocks: candidate card, search-space editor, metric help. */
import { ArrowUpRight, RotateCcw, Save } from 'lucide-react';
import type { DiscoveryCandidate } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, Chip, NumberInput, Select, cn } from '../ui';
import { WEIGHT_KEYS, fmtParam, rowError, type ParamType, type Scale, type SpaceRow } from './lib';

export function MetricBar({ label, value, title }: { label: string; value: number | null | undefined; title?: string }) {
  const v = typeof value === 'number' && Number.isFinite(value) ? value : null;
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)_38px] items-center gap-1.5" title={title}>
      <span className="truncate text-[9.5px] text-ff-mute">{label}</span>
      <div className="h-[5px] overflow-hidden rounded-full bg-ff-line/70">
        <div className="h-full bg-ff-cyan" style={{ width: `${v === null ? 0 : Math.max(0, Math.min(1, v)) * 100}%` }} />
      </div>
      <span className="text-right font-mono text-[9.5px] tabular-nums text-ff-dim">{v === null ? '—' : v.toFixed(3)}</span>
    </div>
  );
}

export function CandidateCard({ c, paramKeys, onOpen, onSave, saved }: {
  c: DiscoveryCandidate; paramKeys: string[]; onOpen: () => void; onSave: () => void; saved: boolean;
}) {
  const { t } = useFF();
  const m = c.metrics;
  return (
    <article className="flex min-w-0 flex-col border border-ff-line bg-ff-panel">
      <div className="relative bg-black">
        <img src={c.thumbnail} alt={t('discovery.thumbAlt', { rank: c.rank })} className="block aspect-[4/3] w-full object-cover" draggable={false} />
        <span className="absolute left-1 top-1 bg-black/70 px-1 font-mono text-[10px] text-ff-ink">#{c.rank}</span>
        <span className="absolute right-1 top-1 bg-black/70 px-1 font-mono text-[10.5px] text-ff-accent" title={t('discovery.score')}>{m.score.toFixed(3)}</span>
      </div>
      <div className="space-y-1 px-1.5 py-1.5">
        {WEIGHT_KEYS.map((k) => (
          <MetricBar key={k} label={t(`discovery.metric.${k}`)} value={m[k]} title={t(`discovery.metric.${k}.help`)} />
        ))}
        <div className="flex justify-between font-mono text-[9.5px] text-ff-mute">
          <span title={t('discovery.metric.dimension_raw.help')}>D̂ {m.dimension_raw === null || m.dimension_raw === undefined ? '—' : m.dimension_raw.toFixed(3)}</span>
          <span title={t('discovery.metric.inside_fraction.help')}>{t('discovery.inside')} {(m.inside_fraction * 100).toFixed(1)}%</span>
          <span title={t('discovery.evalIndexHint')}>eval {c.index + 1}</span>
        </div>
        <div className="border-t border-ff-line/60 pt-1 font-mono text-[9.5px] leading-snug text-ff-dim">
          {paramKeys.map((k) => (
            <div key={k} className="flex justify-between gap-2">
              <span className="text-ff-mute">{k}</span>
              <span className="truncate">{fmtParam((c.params as Record<string, unknown>)[k])}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-auto grid grid-cols-2 gap-1 border-t border-ff-line p-1">
        <Button size="xs" icon={Save} onClick={onSave} disabled={saved} title={saved ? t('discovery.alreadySaved') : t('discovery.saveHint')}>
          {saved ? t('discovery.saved') : t('common.save')}
        </Button>
        <Button size="xs" variant="primary" icon={ArrowUpRight} onClick={onOpen}>{t('discovery.open')}</Button>
      </div>
    </article>
  );
}

export function SpaceEditor({ rows, onChange, onReset }: { rows: SpaceRow[]; onChange: (rows: SpaceRow[]) => void; onReset: () => void }) {
  const { t } = useFF();
  const patch = (key: string, p: Partial<SpaceRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{t('discovery.space')}</span>
        <Button size="xs" variant="ghost" icon={RotateCcw} onClick={onReset}>{t('discovery.spaceReset')}</Button>
      </div>
      {rows.map((r) => {
        const err = r.enabled ? rowError(r) : null;
        return (
          <div key={r.key} className={cn('space-y-1 border bg-ff-bg/50 p-1.5', err ? 'border-ff-err/60' : 'border-ff-line')}>
            <label className="flex items-center gap-1.5 text-[11px] text-ff-ink">
              <input type="checkbox" checked={r.enabled} onChange={(e) => patch(r.key, { enabled: e.target.checked })} />
              <span className="font-mono">{r.key}</span>
            </label>
            <div className="grid grid-cols-[1fr_1fr_52px_58px] gap-1">
              <NumberInput value={r.lo} onChange={(v) => patch(r.key, { lo: v })} step={0.01} disabled={!r.enabled} ariaLabel={`${r.key} ${t('discovery.lo')}`} />
              <NumberInput value={r.hi} onChange={(v) => patch(r.key, { hi: v })} step={0.01} disabled={!r.enabled} ariaLabel={`${r.key} ${t('discovery.hi')}`} />
              <Select value={r.scale} onChange={(v: Scale) => patch(r.key, { scale: v })} disabled={!r.enabled} ariaLabel={t('discovery.scale')}
                options={[{ value: 'lin', label: 'lin' }, { value: 'log', label: 'log' }]} />
              <Select value={r.type} onChange={(v: ParamType) => patch(r.key, { type: v })} disabled={!r.enabled} ariaLabel={t('discovery.type')}
                options={[{ value: 'float', label: 'float' }, { value: 'int', label: 'int' }]} />
            </div>
            {err ? <p className="text-[10px] text-ff-err">{t(`discovery.space.${err}`)}</p> : null}
          </div>
        );
      })}
      <p className="text-[10px] leading-relaxed text-ff-mute">{t('discovery.spaceHelp')}</p>
    </div>
  );
}

export function MetricsHelp() {
  const { t } = useFF();
  const keys = [...WEIGHT_KEYS, 'score', 'inside_fraction'] as const;
  return (
    <section className="border border-ff-line bg-ff-panel px-2.5 py-2">
      <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">{t('discovery.metricsTitle')}</h3>
      <dl className="grid gap-x-4 gap-y-1 text-[10.5px] leading-relaxed md:grid-cols-2">
        {keys.map((k) => (
          <div key={k}>
            <dt className="inline font-medium text-ff-ink">{t(`discovery.metric.${k}`)}</dt>
            <dd className="inline text-ff-dim"> — {t(`discovery.metric.${k}.help`)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 text-[10px] text-ff-mute">{t('discovery.metricsNote')}</p>
    </section>
  );
}

export function StrategyChip({ strategy }: { strategy: string }) {
  const { t } = useFF();
  return <Chip tone={strategy === 'evolution' ? 'accent' : 'cyan'}>{t(`discovery.strategy.${strategy}`)}</Chip>;
}
