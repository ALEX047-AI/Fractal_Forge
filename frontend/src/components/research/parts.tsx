/** Shared building blocks of the Research Lab workspace. */
import React from 'react';
import { BookOpen, Square } from 'lucide-react';
import type { Job, MeasureResult, ResearchTarget } from '../../api/types';
import { useFF } from '../../lib/store';
import Thumb from '../Thumb';
import { Button, Chip, Field, Note, Progress, Select } from '../ui';
import { cn } from '../../lib/cn';
import { LogLogChart } from './charts';
import { useLogLogLabels, useSourceParams, type SourceId } from './hooks';
import { fmt, fmtPct, fmtSigned } from './lib';
import { translateWarning } from './warnings';

// ------------------------------------------------------------------ layout

/** Central results area + right configuration panel (stacked on narrow screens). */
export function Workspace({ config, children }: { config: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="ff-scroll order-2 min-w-0 flex-1 p-2 lg:order-1 lg:overflow-y-auto">
        <div className="space-y-2">{children}</div>
      </div>
      <aside className="ff-scroll order-1 w-full shrink-0 border-b border-ff-line bg-ff-panel lg:order-2 lg:w-[300px] lg:overflow-y-auto lg:border-b-0 lg:border-l">
        {config}
      </aside>
    </div>
  );
}

export function ConfigSection({
  title,
  children,
  right
}: {
  title: string;
  children: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <section className="border-b border-ff-line px-2.5 py-2.5 last:border-b-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">{title}</h3>
        {right}
      </div>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

export function Hint({ children }: { children: React.ReactNode }) {
  return <p className="text-[10.5px] leading-relaxed text-ff-mute">{children}</p>;
}

// ------------------------------------------------------------------ jobs

export function JobBar({
  job,
  running,
  error,
  onStop
}: {
  job: Job | null;
  running: boolean;
  error: string | null;
  onStop: () => void;
}) {
  const { t } = useFF();
  if (!job && !running && !error) return null;
  const status = job?.status;
  const tone = status === 'completed' ? 'ok' : status === 'failed' ? 'err' : status === 'cancelled' ? 'warn' : 'cyan';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Chip tone={tone}>{status ? t(`job.${status}`) : t('research.submitting')}</Chip>
        <span className="font-mono text-[10.5px] tabular-nums text-ff-mute">
          {job ? `${Math.round(job.progress * 100)} %` : ''}
        </span>
        <Button
          size="xs"
          variant="danger"
          icon={Square}
          className="ml-auto"
          onClick={onStop}
          disabled={!running || !job}
          title={running ? t('research.stopHint') : t('research.notRunning')}
        >
          {t('common.stop')}
        </Button>
      </div>
      <Progress value={job?.progress ?? 0} tone={status === 'completed' ? 'ok' : 'cyan'} />
      {status === 'cancelled' ? <Note tone="warn">{t('research.jobCancelled')}</Note> : null}
      {error ? (
        <Note tone="err">
          {t('research.jobFailed')}: {error.split('\n')[0]}
        </Note>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ methodology

export function Methodology({ extra }: { extra?: React.ReactNode }) {
  const { t } = useFF();
  return (
    <section className="border border-ff-line bg-ff-panel px-2.5 py-2">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
        <BookOpen size={12} aria-hidden /> {t('research.method.title')}
      </div>
      <ul className="list-disc space-y-0.5 pl-4 text-[10.5px] leading-relaxed text-ff-dim">
        <li>{t('research.method.estimate')}</li>
        <li>{t('research.method.depends')}</li>
        <li>{t('research.method.escape')}</li>
        <li>{t('research.method.ci')}</li>
        {extra}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ source & target

export function SourceField({
  value,
  onChange,
  showPreview = true
}: {
  value: SourceId;
  onChange: (v: SourceId) => void;
  showPreview?: boolean;
}) {
  const { t, label, catalog, params, spec, color } = useFF();
  const resolved = useSourceParams(value);
  const studioName = label(spec(params.fractal)?.name) || params.fractal;
  const options = [
    { value: 'studio' as SourceId, label: `${t('research.source.studio')} · ${studioName}` },
    ...(catalog?.fractals || []).map((f) => ({
      value: f.id,
      label: `${label(f.name)} · ${t('research.source.defaults')}`
    }))
  ];
  return (
    <div className="space-y-1.5">
      <Field label={t('research.source')}>
        <Select value={value} onChange={onChange} options={options} ariaLabel={t('research.source')} />
      </Field>
      {showPreview ? (
        <div className="flex items-center gap-2">
          <Thumb
            params={resolved}
            color={value === 'studio' ? color : undefined}
            width={96}
            height={64}
            className="w-[96px] shrink-0 border border-ff-line"
          />
          <div className="min-w-0 font-mono text-[10px] leading-snug text-ff-mute">
            <div className="truncate text-ff-dim">{resolved.fractal}</div>
            <div className="truncate">
              c=({fmt(resolved.center_x, 4)}, {fmt(resolved.center_y, 4)})
            </div>
            <div className="truncate">
              span={resolved.span.toPrecision(4)} · it={resolved.max_iter}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function TargetField({
  value,
  onChange,
  allowExterior = true
}: {
  value: ResearchTarget;
  onChange: (v: ResearchTarget) => void;
  allowExterior?: boolean;
}) {
  const { t } = useFF();
  const opts: ResearchTarget[] = allowExterior ? ['boundary', 'set', 'exterior'] : ['set', 'boundary'];
  return (
    <div className="space-y-1">
      <Field label={t('research.target')}>
        <Select
          value={value}
          onChange={onChange}
          ariaLabel={t('research.target')}
          options={opts.map((o) => ({ value: o, label: t(`research.target.${o}`) }))}
        />
      </Field>
      <Hint>{t(`research.target.${value}.help`)}</Hint>
    </div>
  );
}

// ------------------------------------------------------------------ measurement result

function Metric({
  label,
  value,
  sub,
  tone,
  title
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: string;
  title?: string;
}) {
  return (
    <div className="min-w-0 border border-ff-line bg-ff-bg/60 px-2 py-1.5" title={title}>
      <div className="truncate text-[9.5px] uppercase tracking-[0.07em] text-ff-mute">{label}</div>
      <div className={cn('truncate font-mono text-[13px] tabular-nums leading-tight', tone || 'text-ff-ink')}>
        {value}
      </div>
      {sub ? <div className="truncate font-mono text-[9.5px] text-ff-mute">{sub}</div> : null}
    </div>
  );
}

export function MeasureResultView({
  result,
  actions,
  stale
}: {
  result: MeasureResult;
  actions?: React.ReactNode;
  stale?: boolean;
}) {
  const { t, label } = useFF();
  const labels = useLogLogLabels();
  const ref = result.reference;
  const ci = result.ci95;
  return (
    <div className="space-y-2">
      <section className="border border-ff-line bg-ff-panel">
        <header className="flex flex-wrap items-center gap-2 border-b border-ff-line px-2.5 py-1.5">
          <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">{t('research.result')}</h3>
          <Chip tone="accent">{t(`research.target.${result.target}`)}</Chip>
          {stale ? (
            <Chip tone="warn" title={t('research.staleHint')}>
              {t('research.stale')}
            </Chip>
          ) : null}
          <div className="ml-auto flex flex-wrap items-center gap-1">{actions}</div>
        </header>
        <div className="grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-4 xl:grid-cols-8">
          <Metric
            label={t('research.dEstimate')}
            value={fmt(result.dimension)}
            tone="text-ff-accent"
            title={t('research.dEstimateHint')}
          />
          <Metric
            label={t('research.ci95')}
            value={`${fmt(ci[0], 3)} … ${fmt(ci[1], 3)}`}
            sub={`± ${fmt((ci[1] - ci[0]) / 2, 3)}`}
          />
          <Metric
            label="R²"
            value={fmt(result.r_squared, 5)}
            tone={result.r_squared >= 0.99 ? 'text-ff-ok' : 'text-ff-warn'}
          />
          <Metric label={t('research.stderr')} value={fmt(result.stderr, 4)} />
          <Metric
            label={t('research.scalesUsed')}
            value={result.scales_used}
            sub={result.fit_range ? `s = ${result.fit_range[0]} … ${result.fit_range[1]} px` : undefined}
          />
          <Metric
            label={t('research.fill')}
            value={fmtPct(result.fill_fraction, 2)}
            sub={result.mask_pixels !== undefined ? `${result.mask_pixels.toLocaleString()} px` : undefined}
          />
          <Metric
            label={t('research.reference')}
            value={ref ? fmt(ref.value) : '—'}
            sub={ref ? ref.formula || '' : t('research.noReference')}
            tone="text-ff-ok"
            title={label(ref?.note) || undefined}
          />
          <Metric
            label={t('research.deviation')}
            value={ref?.deviation !== undefined ? fmtSigned(ref.deviation) : '—'}
            tone={ref?.deviation !== undefined && Math.abs(ref.deviation) > 0.1 ? 'text-ff-warn' : undefined}
          />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 border-t border-ff-line/60 px-2.5 py-1 font-mono text-[10px] text-ff-mute">
          <span>
            {t('research.method')}: {result.method}
          </span>
          {result.elapsed_ms !== undefined ? (
            <span>
              {t('research.elapsed')}: {result.elapsed_ms} ms
            </span>
          ) : null}
          {result.config_hash ? (
            <span title={t('research.hashHint')}>
              {t('research.hash')}: {result.config_hash}
            </span>
          ) : null}
          {result.mask_shape ? (
            <span>
              {t('research.maskShape')}: {result.mask_shape[1]}×{result.mask_shape[0]}
            </span>
          ) : null}
          {result.image ? (
            <span>
              {t('research.image.size')}: {result.image.width}×{result.image.height} · {t('research.image.detected')}:{' '}
              {fmt(result.image.threshold, 4)}
              {result.image.invert ? ` · ${t('research.image.invert')}` : ''}
            </span>
          ) : null}
        </div>
        {ref?.note ? (
          <div className="border-t border-ff-line/60 px-2.5 py-1 text-[10.5px] text-ff-mute">
            {t('research.refNote')}: {ref.note}
          </div>
        ) : null}
      </section>

      {result.warnings.length ? (
        <Note tone="warn">
          <div className="mb-0.5 font-medium">{t('research.warnings')}</div>
          <ul className="list-disc pl-4">
            {result.warnings.map((w) => (
              <li key={w}>{translateWarning(w, t)}</li>
            ))}
          </ul>
        </Note>
      ) : null}

      <div className="grid gap-2 xl:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <section className="border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center border-b border-ff-line px-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
            {t('research.mask')}
          </header>
          <div className="p-2">
            {result.mask_png ? (
              <img
                src={result.mask_png}
                alt={t('research.mask')}
                className="mx-auto block w-full max-w-[300px] border border-ff-line bg-black"
                style={{ imageRendering: 'pixelated' }}
              />
            ) : (
              <div className="flex h-[160px] items-center justify-center border border-dashed border-ff-line text-center text-[10.5px] text-ff-mute">
                {t('research.maskNotStored')}
              </div>
            )}
            <p className="mt-1.5 text-[10px] leading-relaxed text-ff-mute">{t('research.maskCaption')}</p>
          </div>
        </section>
        <section className="min-w-0 border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center border-b border-ff-line px-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
            {t('research.loglog')}
          </header>
          <div className="p-2">
            <LogLogChart
              labels={labels}
              series={[
                {
                  key: 'm',
                  label: t('research.dEstimate'),
                  rows: result.rows,
                  dimension: result.dimension,
                  intercept: result.intercept
                }
              ]}
            />
          </div>
        </section>
      </div>

      <BoxTable rows={result.rows} />
    </div>
  );
}

export function BoxTable({ rows }: { rows: MeasureResult['rows'] }) {
  const { t } = useFF();
  return (
    <section className="border border-ff-line bg-ff-panel">
      <header className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
        <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
          {t('research.table')}
        </span>
        <span className="font-mono text-[10px] text-ff-mute">
          {rows.length} {t('research.scales')}
        </span>
      </header>
      <div className="ff-scroll max-h-[260px] overflow-auto">
        <table className="ff-table">
          <thead>
            <tr>
              <th className="num">{t('research.col.box')}</th>
              <th className="num">N(s)</th>
              <th className="num">log(1/s)</th>
              <th className="num">log N</th>
              <th>{t('research.col.inFit')}</th>
              <th className="num" title={t('research.col.localSlopeHint')}>
                {t('research.col.localSlope')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.box_size} className={r.used_in_fit ? '' : 'opacity-50'}>
                <td className="num">{r.box_size}</td>
                <td className="num">{r.count.toLocaleString()}</td>
                <td className="num">{fmt(r.log_inv_size)}</td>
                <td className="num">{fmt(r.log_count)}</td>
                <td>{r.used_in_fit ? <Chip tone="ok">{t('common.yes')}</Chip> : <Chip>{t('common.no')}</Chip>}</td>
                <td className="num">{fmt(r.local_slope, 3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
