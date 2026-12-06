/** Result views of batch image analysis, saved studies and their comparison. */
import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { useFF } from '../../lib/store';
import { Chip, Note, Select } from '../ui';
import { cn } from '../../lib/cn';
import { LogLogChart } from './charts';
import { SERIES_COLORS } from './chartColors';
import type { Aggregate, BatchParams, BatchRow, StudyCompareResult } from './batchLib';
import { compareSeries, okRows, warningCounts } from './batchLib';
import { fmt, fmtPct, fmtSigned } from './lib';
import { useLogLogLabels, useParamsText } from './hooks';
import { translateWarning } from './warnings';

function Box({
  title,
  right,
  children,
  className
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('min-w-0 border border-ff-line bg-ff-panel', className)}>
      <header className="flex min-h-8 flex-wrap items-center justify-between gap-2 border-b border-ff-line px-2.5 py-1">
        <span className="truncate text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">{title}</span>
        <div className="flex flex-wrap items-center gap-1">{right}</div>
      </header>
      {children}
    </section>
  );
}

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

export function AggregateView({ agg, failed }: { agg: Aggregate | null; failed: number }) {
  const { t } = useFF();
  if (!agg) return <Note tone="err">{t('research.batch.noSuccess')}</Note>;
  return (
    <div className="grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-4 xl:grid-cols-7">
      <Metric
        label={t('research.batch.images')}
        value={agg.n}
        sub={failed ? `${t('research.batch.failed')}: ${failed}` : undefined}
        tone={failed ? 'text-ff-warn' : undefined}
      />
      <Metric
        label={t('research.batch.meanD')}
        value={fmt(agg.mean)}
        tone="text-ff-accent"
        title={t('research.batch.meanHint')}
      />
      <Metric
        label={t('research.batch.meanCi')}
        value={agg.mean_ci95 ? `${fmt(agg.mean_ci95[0], 3)} … ${fmt(agg.mean_ci95[1], 3)}` : '—'}
        title={t('research.batch.meanCiHint')}
      />
      <Metric
        label={t('research.batch.std')}
        value={fmt(agg.std, 4)}
        sub={agg.sem !== null ? `SEM ${fmt(agg.sem, 4)}` : undefined}
      />
      <Metric label={t('research.batch.median')} value={fmt(agg.median)} />
      <Metric label={t('research.batch.min')} value={fmt(agg.min)} />
      <Metric label={t('research.batch.max')} value={fmt(agg.max)} sub={`Δ ${fmt(agg.range, 4)}`} />
    </div>
  );
}

/** Aggregate + warnings + per-image table + overlaid log-log plot + masks of one batch / study. */
export function BatchResultView({
  rows,
  aggregate,
  failed,
  params,
  maskSrc,
  actions,
  title
}: {
  rows: BatchRow[];
  aggregate: Aggregate | null;
  failed: number;
  params: BatchParams;
  maskSrc: (r: BatchRow) => string | undefined;
  actions?: React.ReactNode;
  title: React.ReactNode;
}) {
  const { t } = useFF();
  const labels = useLogLogLabels();
  const paramsText = useParamsText();
  const good = okRows(rows);
  const warns = warningCounts(good);
  const color = (i: number) => SERIES_COLORS[i % SERIES_COLORS.length];
  const colorOf = new Map(good.map((r, i) => [r.index, color(i)]));
  return (
    <div className="space-y-2">
      <section className="border border-ff-line bg-ff-panel">
        <header className="flex flex-wrap items-center gap-2 border-b border-ff-line px-2.5 py-1.5">
          <h3 className="min-w-0 truncate text-[11.5px] text-ff-ink">{title}</h3>
          <Chip tone="accent">{paramsText(params)}</Chip>
          <div className="ml-auto flex flex-wrap items-center gap-1">{actions}</div>
        </header>
        <AggregateView agg={aggregate} failed={failed} />
        <div className="border-t border-ff-line/60 px-2.5 py-1 text-[10.5px] text-ff-mute">
          {t('research.batch.aggNote')}
        </div>
      </section>

      {warns.length ? (
        <Note tone="warn">
          <div className="mb-0.5 font-medium">{t('research.warnings')}</div>
          <ul className="list-disc pl-4">
            {warns.map((w) => (
              <li key={w.text}>
                {translateWarning(w.text, t)}{' '}
                <span className="font-mono text-ff-mute">
                  ({t('research.batch.inImages', { n: w.count, total: good.length })})
                </span>
              </li>
            ))}
          </ul>
        </Note>
      ) : null}

      <Box
        title={t('research.batch.perImage')}
        right={<span className="font-mono text-[10px] text-ff-mute">{rows.length}</span>}
      >
        <div className="ff-scroll max-h-[420px] overflow-auto">
          <table className="ff-table">
            <thead>
              <tr>
                <th>{t('research.batch.file')}</th>
                <th>{t('research.batch.size')}</th>
                <th className="num">{t('research.batch.thr')}</th>
                <th className="num">{t('research.dEstimate')}</th>
                <th className="num">{t('research.ci95')}</th>
                <th className="num">R²</th>
                <th className="num">{t('research.scalesUsed')}</th>
                <th className="num">{t('research.fill')}</th>
                <th>{t('research.warnings')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.index}>
                  <td className="max-w-[220px]">
                    <span
                      className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                      style={{ background: colorOf.get(r.index) || 'transparent' }}
                    />
                    <span className="truncate" title={r.label}>
                      {r.label}
                    </span>
                  </td>
                  {r.error ? (
                    <td colSpan={8}>
                      <span className="text-ff-err">{r.error}</span>
                    </td>
                  ) : (
                    <>
                      <td className="font-mono text-[10.5px]">
                        {r.image ? `${r.image.width}×${r.image.height} ${r.image.format}` : '—'}
                      </td>
                      <td className="num">{fmt(r.threshold_used, 3)}</td>
                      <td className="num text-ff-accent">{fmt(r.dimension)}</td>
                      <td className="num">{r.ci95 ? `[${fmt(r.ci95[0], 3)}; ${fmt(r.ci95[1], 3)}]` : '—'}</td>
                      <td className={cn('num', (r.r_squared ?? 1) < 0.99 ? 'text-ff-warn' : undefined)}>
                        {fmt(r.r_squared, 5)}
                      </td>
                      <td className="num">
                        {r.scales_used}
                        {r.fit_range ? (
                          <span className="text-ff-mute">
                            {' '}
                            ({r.fit_range[0]}–{r.fit_range[1]})
                          </span>
                        ) : null}
                      </td>
                      <td className="num">{fmtPct(r.fill_fraction)}</td>
                      <td className="max-w-[340px] text-[10.5px]">
                        {r.warnings.length ? (
                          <ul className="space-y-0.5">
                            {r.warnings.map((w) => (
                              <li key={w} className="flex gap-1 text-ff-warn">
                                <AlertTriangle size={11} className="mt-0.5 shrink-0" aria-hidden />
                                {translateWarning(w, t)}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <Chip tone="ok">{t('research.batch.noWarnings')}</Chip>
                        )}
                      </td>
                    </>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Box>

      <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
        <Box title={t('research.loglog')}>
          <div className="p-2">
            <LogLogChart
              labels={labels}
              height={280}
              series={good.map((r, i) => ({
                key: String(r.index),
                label: `${r.index + 1}. ${r.label}`,
                color: color(i),
                rows: r.rows,
                dimension: r.dimension,
                intercept: r.intercept
              }))}
            />
          </div>
        </Box>
        <Box title={t('research.cmp.masks')}>
          <div className="grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-3 xl:grid-cols-2">
            {good.map((r, i) => {
              const src = maskSrc(r);
              return (
                <figure key={r.index} className="min-w-0">
                  {src ? (
                    <img
                      src={src}
                      alt={`${t('research.mask')}: ${r.label}`}
                      className="w-full border bg-black"
                      style={{ borderColor: color(i), imageRendering: 'pixelated' }}
                    />
                  ) : (
                    <div className="flex aspect-square items-center justify-center border border-dashed border-ff-line text-[10px] text-ff-mute">
                      {t('research.maskNotStored')}
                    </div>
                  )}
                  <figcaption className="mt-0.5 truncate text-[10px] text-ff-dim" title={r.label}>
                    {r.label} · {fmt(r.dimension, 3)}
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </Box>
      </div>
    </div>
  );
}

/** Side-by-side comparison of saved studies: table + overlaid log-log plot. */
export function StudyCompareView({ result }: { result: StudyCompareResult }) {
  const { t } = useFF();
  const labels = useLogLogLabels();
  const paramsText = useParamsText();
  const [mode, setMode] = useState<'pooled' | 'images'>('pooled');
  const series = compareSeries(result.studies, mode, SERIES_COLORS);
  return (
    <div className="space-y-2">
      {!result.same_params ? <Note tone="warn">{t('research.studies.diffParams')}</Note> : null}
      <Box title={t('research.studies.cmpTable')}>
        <div className="ff-scroll overflow-auto">
          <table className="ff-table">
            <thead>
              <tr>
                <th>{t('research.studies.name')}</th>
                <th>{t('research.studies.params')}</th>
                <th className="num">{t('research.batch.images')}</th>
                <th className="num">{t('research.batch.meanD')}</th>
                <th className="num">{t('research.batch.meanCi')}</th>
                <th className="num">{t('research.batch.std')}</th>
                <th className="num">
                  {t('research.batch.min')}–{t('research.batch.max')}
                </th>
                <th className="num" title={t('research.studies.pooledHint')}>
                  {t('research.studies.pooledD')}
                </th>
                <th className="num">{t('research.studies.meanCiWidth')}</th>
                <th className="num">{t('research.studies.delta')}</th>
                <th className="num" title={t('research.studies.welchHint')}>
                  p (Welch)
                </th>
              </tr>
            </thead>
            <tbody>
              {result.studies.map((s, i) => (
                <tr key={s.id}>
                  <td>
                    <span
                      className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                      style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }}
                    />
                    {s.name}
                  </td>
                  <td className="text-[10.5px]">{paramsText(s.params)}</td>
                  <td className="num">{s.aggregate?.n ?? 0}</td>
                  <td className="num text-ff-accent">{fmt(s.aggregate?.mean)}</td>
                  <td className="num">
                    {s.aggregate?.mean_ci95
                      ? `[${fmt(s.aggregate.mean_ci95[0], 3)}; ${fmt(s.aggregate.mean_ci95[1], 3)}]`
                      : '—'}
                  </td>
                  <td className="num">{fmt(s.aggregate?.std, 4)}</td>
                  <td className="num">
                    {fmt(s.aggregate?.min, 3)}–{fmt(s.aggregate?.max, 3)}
                  </td>
                  <td className="num">{fmt(s.pooled?.dimension)}</td>
                  <td className="num">{fmt(s.mean_ci_width, 3)}</td>
                  <td className="num">{i === 0 ? '—' : fmtSigned(s.delta_vs_first)}</td>
                  <td className="num">
                    {s.welch_p_vs_first === null
                      ? '—'
                      : s.welch_p_vs_first < 1e-4
                        ? '< 0.0001'
                        : fmt(s.welch_p_vs_first, 4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Box>
      <Box
        title={t('research.loglog')}
        right={
          <Select
            value={mode}
            onChange={setMode}
            className="w-[200px]"
            ariaLabel={t('research.studies.curveMode')}
            options={[
              { value: 'pooled', label: t('research.studies.modePooled') },
              { value: 'images', label: t('research.studies.modeImages') }
            ]}
          />
        }
      >
        <div className="p-2">
          <LogLogChart labels={labels} height={300} series={series} />
          <p className="mt-1 text-[10px] text-ff-mute">
            {mode === 'pooled' ? t('research.studies.pooledHint') : t('research.studies.imagesHint')}
          </p>
        </div>
      </Box>
      {result.studies.some((s) => s.warnings.length) ? (
        <Note tone="warn">
          <div className="mb-0.5 font-medium">{t('research.warnings')}</div>
          <ul className="list-disc pl-4">
            {result.studies.flatMap((s) =>
              s.warnings.map((w) => (
                <li key={`${s.id}${w}`}>
                  <b>{s.name}:</b> {translateWarning(w, t)}
                </li>
              ))
            )}
          </ul>
        </Note>
      ) : null}
      <Note>{t('research.studies.cmpNote')}</Note>
    </div>
  );
}
