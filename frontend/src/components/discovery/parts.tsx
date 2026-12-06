/** Discovery building blocks: candidate card, comparison panel, search-space editor, metric help. */
import { ArrowUpRight, GitCompare, RotateCcw, Save, X } from 'lucide-react';
import type { DiscoveryCandidate } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, Chip, IconButton, NumberInput, Select, cn } from '../ui';
import {
  COMPARE_MAX,
  EXTRA_KEYS,
  WEIGHT_KEYS,
  compareRows,
  fmtParam,
  rowError,
  type CandidateMetrics,
  type ParamType,
  type Scale,
  type SpaceRow
} from './lib';

export function MetricBar({
  label,
  value,
  title
}: {
  label: string;
  value: number | null | undefined;
  title?: string;
}) {
  const v = typeof value === 'number' && Number.isFinite(value) ? value : null;
  return (
    <div className="grid grid-cols-[64px_minmax(0,1fr)_38px] items-center gap-1.5" title={title}>
      <span className="truncate text-[9.5px] text-ff-mute">{label}</span>
      <div className="h-[5px] overflow-hidden rounded-full bg-ff-line/70">
        <div
          className="h-full bg-ff-cyan"
          style={{ width: `${v === null ? 0 : Math.max(0, Math.min(1, v)) * 100}%` }}
        />
      </div>
      <span className="text-right font-mono text-[9.5px] tabular-nums text-ff-dim">
        {v === null ? '—' : v.toFixed(3)}
      </span>
    </div>
  );
}

export function CandidateCard({
  c,
  paramKeys,
  onOpen,
  onSave,
  saved,
  compared,
  compareFull,
  onCompare
}: {
  c: DiscoveryCandidate;
  paramKeys: string[];
  onOpen: () => void;
  onSave: () => void;
  saved: boolean;
  compared: boolean;
  compareFull: boolean;
  onCompare: () => void;
}) {
  const { t } = useFF();
  const m = c.metrics;
  return (
    <article className="flex min-w-0 flex-col border border-ff-line bg-ff-panel">
      <div className="relative bg-black">
        <img
          src={c.thumbnail}
          alt={t('discovery.thumbAlt', { rank: c.rank })}
          className="block aspect-[4/3] w-full object-cover"
          draggable={false}
        />
        <span className="absolute left-1 top-1 bg-black/70 px-1 font-mono text-[10px] text-ff-ink">#{c.rank}</span>
        <label
          className={cn(
            'absolute bottom-1 left-1 flex items-center gap-1 bg-black/70 px-1 text-[10px]',
            compared ? 'text-ff-accent' : 'text-ff-dim'
          )}
          title={
            !compared && compareFull ? t('discovery.compareFull', { n: COMPARE_MAX }) : t('discovery.compareHint2')
          }
        >
          <input
            type="checkbox"
            checked={compared}
            disabled={!compared && compareFull}
            onChange={onCompare}
            aria-label={t('discovery.compareSelect', { rank: c.rank })}
          />
          {t('discovery.compareShort')}
        </label>
        <span
          className="absolute right-1 top-1 bg-black/70 px-1 font-mono text-[10.5px] text-ff-accent"
          title={t('discovery.score')}
        >
          {m.score.toFixed(3)}
        </span>
      </div>
      <div className="space-y-1 px-1.5 py-1.5">
        {WEIGHT_KEYS.map((k) => (
          <MetricBar key={k} label={t(`discovery.metric.${k}`)} value={m[k]} title={t(`discovery.metric.${k}.help`)} />
        ))}
        <div className="flex justify-between font-mono text-[9.5px] text-ff-mute">
          <span title={t('discovery.metric.dimension_raw.help')}>
            D̂ {m.dimension_raw === null ? '—' : m.dimension_raw.toFixed(3)}
          </span>
          <span title={t('discovery.metric.inside_fraction.help')}>
            {t('discovery.inside')} {(m.inside_fraction * 100).toFixed(1)}%
          </span>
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
        <Button
          size="xs"
          icon={Save}
          onClick={onSave}
          disabled={saved}
          title={saved ? t('discovery.alreadySaved') : t('discovery.saveHint')}
        >
          {saved ? t('discovery.saved') : t('common.save')}
        </Button>
        <Button size="xs" variant="primary" icon={ArrowUpRight} onClick={onOpen}>
          {t('discovery.open')}
        </Button>
      </div>
    </article>
  );
}

export function SpaceEditor({
  rows,
  onChange,
  onReset
}: {
  rows: SpaceRow[];
  onChange: (rows: SpaceRow[]) => void;
  onReset: () => void;
}) {
  const { t } = useFF();
  const patch = (key: string, p: Partial<SpaceRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...p } : r)));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{t('discovery.space')}</span>
        <Button size="xs" variant="ghost" icon={RotateCcw} onClick={onReset}>
          {t('discovery.spaceReset')}
        </Button>
      </div>
      {rows.map((r) => {
        const err = r.enabled ? rowError(r) : null;
        return (
          <div
            key={r.key}
            className={cn('space-y-1 border bg-ff-bg/50 p-1.5', err ? 'border-ff-err/60' : 'border-ff-line')}
          >
            <label className="flex items-center gap-1.5 text-[11px] text-ff-ink">
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={(e) => patch(r.key, { enabled: e.target.checked })}
              />
              <span className="font-mono">{r.key}</span>
            </label>
            <div className="grid grid-cols-[1fr_1fr_52px_58px] gap-1">
              <NumberInput
                value={r.lo}
                onChange={(v) => patch(r.key, { lo: v })}
                step={0.01}
                disabled={!r.enabled}
                ariaLabel={`${r.key} ${t('discovery.lo')}`}
              />
              <NumberInput
                value={r.hi}
                onChange={(v) => patch(r.key, { hi: v })}
                step={0.01}
                disabled={!r.enabled}
                ariaLabel={`${r.key} ${t('discovery.hi')}`}
              />
              <Select
                value={r.scale}
                onChange={(v: Scale) => patch(r.key, { scale: v })}
                disabled={!r.enabled}
                ariaLabel={t('discovery.scale')}
                options={[
                  { value: 'lin', label: 'lin' },
                  { value: 'log', label: 'log' }
                ]}
              />
              <Select
                value={r.type}
                onChange={(v: ParamType) => patch(r.key, { type: v })}
                disabled={!r.enabled}
                ariaLabel={t('discovery.type')}
                options={[
                  { value: 'float', label: 'float' },
                  { value: 'int', label: 'int' }
                ]}
              />
            </div>
            {err ? <p className="text-[10px] text-ff-err">{t(`discovery.space.${err}`)}</p> : null}
          </div>
        );
      })}
      <p className="text-[10px] leading-relaxed text-ff-mute">{t('discovery.spaceHelp')}</p>
    </div>
  );
}

function fmtMetric(key: string, v: number | null): string {
  if (v === null) return '—';
  return key === 'boundary_fraction' || key === 'inside_fraction' ? `${(v * 100).toFixed(1)}%` : v.toFixed(3);
}

/** Side-by-side view of 2–4 selected candidates with a table of every metric and the searched parameters. */
export function ComparePanel({
  list,
  paramKeys,
  onRemove,
  onClear
}: {
  list: DiscoveryCandidate[];
  paramKeys: string[];
  onRemove: (rank: number) => void;
  onClear: () => void;
}) {
  const { t } = useFF();
  const rows = compareRows(list);
  return (
    <section className="border border-ff-line bg-ff-panel" aria-label={t('discovery.compareTitle')}>
      <header className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
        <span className="flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
          <GitCompare size={12} aria-hidden /> {t('discovery.compareTitle')} ({list.length}/{COMPARE_MAX})
        </span>
        <Button size="xs" variant="ghost" onClick={onClear}>
          {t('discovery.compareClear')}
        </Button>
      </header>
      {list.length < 2 ? (
        <p className="px-2.5 py-2 text-[10.5px] text-ff-mute">{t('discovery.compareNeedTwo')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="ff-table">
            <thead>
              <tr>
                <th>{t('discovery.compareMetric')}</th>
                {list.map((c) => (
                  <th key={c.rank} className="num">
                    <div className="flex flex-col items-end gap-1">
                      <img
                        src={c.thumbnail}
                        alt={t('discovery.thumbAlt', { rank: c.rank })}
                        className="block aspect-[4/3] w-[120px] border border-ff-line bg-black object-cover"
                        draggable={false}
                      />
                      <span className="flex items-center gap-1 font-mono">
                        #{c.rank}
                        <IconButton
                          icon={X}
                          size={11}
                          label={t('discovery.compareRemove', { rank: c.rank })}
                          onClick={() => onRemove(c.rank)}
                        />
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td title={t(`discovery.metric.${r.key}.help`)}>
                    {t(`discovery.metric.${r.key}`)}
                    {(EXTRA_KEYS as readonly string[]).includes(r.key) ? (
                      <span className="ml-1 text-[9px] text-ff-mute">{t('discovery.descriptive')}</span>
                    ) : null}
                  </td>
                  {r.values.map((v, i) => (
                    <td key={i} className={cn('num', r.max === i && 'font-semibold text-ff-accent')}>
                      {fmtMetric(r.key, v)}
                      {r.key === 'dimension_raw' && v !== null ? (
                        <CiNote m={list[i].metrics as CandidateMetrics} />
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
              {paramKeys.map((k) => (
                <tr key={`p-${k}`}>
                  <td className="font-mono text-ff-mute">{k}</td>
                  {list.map((c) => (
                    <td key={c.rank} className="num font-mono">
                      {fmtParam((c.params as Record<string, unknown>)[k])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-2.5 py-1.5 text-[10px] leading-relaxed text-ff-mute">{t('discovery.compareNote')}</p>
        </div>
      )}
    </section>
  );
}

function CiNote({ m }: { m: CandidateMetrics }) {
  const { t } = useFF();
  if (!m.dimension_ci95) return null;
  const [lo, hi] = m.dimension_ci95;
  return (
    <span className="block text-[9px] text-ff-mute" title={t('discovery.ciHint', { n: m.dimension_scales ?? '—' })}>
      95% CI {lo.toFixed(2)}…{hi.toFixed(2)}
    </span>
  );
}

export function MetricsHelp() {
  const { t } = useFF();
  const keys = [...WEIGHT_KEYS, 'score', ...EXTRA_KEYS] as const;
  return (
    <section className="border border-ff-line bg-ff-panel px-2.5 py-2">
      <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
        {t('discovery.metricsTitle')}
      </h3>
      <dl className="grid gap-x-4 gap-y-1 text-[10.5px] leading-relaxed md:grid-cols-2">
        {keys.map((k) => (
          <div key={k}>
            <dt className="inline font-medium text-ff-ink">{t(`discovery.metric.${k}`)}</dt>
            <dd className="inline text-ff-dim"> — {t(`discovery.metric.${k}.help`)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1.5 text-[10px] text-ff-mute">{t('discovery.metricsNote')}</p>
      <p className="mt-1 text-[10px] font-medium text-ff-warn">{t('discovery.notBeauty')}</p>
    </section>
  );
}

export function StrategyChip({ strategy }: { strategy: string }) {
  const { t } = useFF();
  return <Chip tone={strategy === 'evolution' ? 'accent' : 'cyan'}>{t(`discovery.strategy.${strategy}`)}</Chip>;
}
