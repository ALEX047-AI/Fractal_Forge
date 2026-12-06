/** Result views of the research studies (resolution, sensitivity, comparison). */
import React from 'react';
import { useFF } from '../../lib/store';
import { Chip, KeyValue } from '../ui';
import { cn } from '../../lib/cn';
import { ErrorBarChart, LogLogChart } from './charts';
import { SERIES_COLORS } from './chartColors';
import type { CompareResult, ResolutionResult, SensitivityResult } from './lib';
import { fmt, fmtPct, fmtSigned, interceptThroughMean } from './lib';

import { useLogLogLabels } from './hooks';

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
      <header className="flex h-8 items-center justify-between gap-2 border-b border-ff-line px-2.5">
        <span className="truncate text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">{title}</span>
        <div className="flex items-center gap-1">{right}</div>
      </header>
      {children}
    </section>
  );
}

export function ResolutionView({ result }: { result: ResolutionResult }) {
  const { t } = useFF();
  const ref = result.reference;
  return (
    <div className="space-y-2">
      <Box title={t('research.res.chart')} right={<Chip tone="accent">{t(`research.target.${result.target}`)}</Chip>}>
        <div className="p-2">
          <ErrorBarChart
            log2X
            points={result.rows.map((r) => ({ x: r.resolution, y: r.dimension, lo: r.ci_low, hi: r.ci_high }))}
            xLabel={t('research.axis.resolution')}
            yLabel={t('research.axis.d')}
            reference={
              ref
                ? {
                    value: ref.value,
                    label: `${t('research.reference')} ${fmt(ref.value)}${ref.formula ? ` (${ref.formula})` : ''}`
                  }
                : null
            }
            ariaLabel={t('research.res.chart')}
            seriesLabel={t('research.dEstimate')}
            ciLabel={t('research.ci95')}
          />
        </div>
      </Box>
      <Box title={t('research.table')}>
        <div className="ff-scroll overflow-auto">
          <table className="ff-table">
            <thead>
              <tr>
                <th className="num">{t('research.col.resolution')}</th>
                <th className="num">{t('research.dEstimate')}</th>
                <th className="num">{t('research.ci95')}</th>
                <th className="num">R²</th>
                <th className="num">{t('research.scalesUsed')}</th>
                {ref ? <th className="num">{t('research.deviation')}</th> : null}
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r) => (
                <tr key={r.resolution}>
                  <td className="num">{r.resolution}²</td>
                  <td className="num text-ff-accent">{fmt(r.dimension)}</td>
                  <td className="num">
                    [{fmt(r.ci_low, 3)}; {fmt(r.ci_high, 3)}]
                  </td>
                  <td className="num">{fmt(r.r_squared, 5)}</td>
                  <td className="num">{r.scales}</td>
                  {ref ? <td className="num">{fmtSigned(r.dimension - ref.value)}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Box>
    </div>
  );
}

export function SensitivityView({ result }: { result: SensitivityResult }) {
  const { t } = useFF();
  const s = result.summary;
  const failed = result.rows.filter((r) => r.error).length;
  return (
    <div className="space-y-2">
      <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_220px]">
        <Box
          title={t('research.sens.chart', { p: result.parameter })}
          right={<Chip tone="accent">{t(`research.target.${result.target}`)}</Chip>}
        >
          <div className="p-2">
            <ErrorBarChart
              points={result.rows.map((r) => ({
                x: r.value,
                y: r.dimension,
                lo: r.ci_low,
                hi: r.ci_high,
                note: r.error || undefined
              }))}
              xLabel={result.parameter}
              yLabel={t('research.axis.d')}
              ariaLabel={t('research.sens.chart', { p: result.parameter })}
              seriesLabel={t('research.dEstimate')}
              ciLabel={t('research.ci95')}
            />
          </div>
        </Box>
        <Box title={t('research.sens.summary')}>
          <div className="px-2.5 py-1.5">
            {s ? (
              <>
                <KeyValue label={t('research.sens.min')} value={fmt(s.min)} />
                <KeyValue label={t('research.sens.max')} value={fmt(s.max)} />
                <KeyValue label={t('research.sens.range')} value={fmt(s.range)} />
                <KeyValue label={t('research.sens.mean')} value={fmt(s.mean)} />
                <KeyValue label={t('research.sens.std')} value={fmt(s.std)} />
              </>
            ) : (
              <p className="py-2 text-[11px] text-ff-mute">{t('research.sens.noSummary')}</p>
            )}
            <KeyValue label={t('research.sens.failed')} value={`${failed} / ${result.rows.length}`} />
            <p className="mt-1.5 text-[10px] leading-relaxed text-ff-mute">{t('research.sens.summaryNote')}</p>
          </div>
        </Box>
      </div>
      <Box title={t('research.table')}>
        <div className="ff-scroll max-h-[320px] overflow-auto">
          <table className="ff-table">
            <thead>
              <tr>
                <th className="num">{result.parameter}</th>
                <th className="num">{t('research.dEstimate')}</th>
                <th className="num">{t('research.ci95')}</th>
                <th className="num">R²</th>
                <th className="num">{t('research.fill')}</th>
                <th>{t('research.col.status')}</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r, i) => (
                <tr key={i}>
                  <td className="num">{+r.value.toPrecision(8)}</td>
                  <td className="num text-ff-accent">{fmt(r.dimension)}</td>
                  <td className="num">{r.ci_low !== null ? `[${fmt(r.ci_low, 3)}; ${fmt(r.ci_high, 3)}]` : '—'}</td>
                  <td className="num">{fmt(r.r_squared, 5)}</td>
                  <td className="num">{fmtPct(r.fill_fraction)}</td>
                  <td className="max-w-[320px] text-[10.5px]">
                    {r.error ? <span className="text-ff-err">{r.error}</span> : <span className="text-ff-ok">OK</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Box>
    </div>
  );
}

export function CompareView({ result }: { result: CompareResult }) {
  const { t } = useFF();
  const labels = useLogLogLabels();
  return (
    <div className="space-y-2">
      <Box title={t('research.table')}>
        <div className="ff-scroll overflow-auto">
          <table className="ff-table">
            <thead>
              <tr>
                <th>{t('research.cmp.label')}</th>
                <th>{t('common.family')}</th>
                <th>{t('research.target')}</th>
                <th className="num">{t('research.dEstimate')}</th>
                <th className="num">{t('research.ci95')}</th>
                <th className="num">R²</th>
                <th className="num">{t('research.fill')}</th>
                <th className="num">{t('research.reference')}</th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((r, i) => (
                <tr key={i}>
                  <td>
                    <span
                      className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle"
                      style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }}
                    />
                    {r.label}
                  </td>
                  <td className="font-mono text-[10.5px]">{r.fractal}</td>
                  <td className="text-[10.5px]">{t(`research.target.${r.target}`)}</td>
                  <td className="num text-ff-accent">{fmt(r.dimension)}</td>
                  <td className="num">
                    [{fmt(r.ci_low, 3)}; {fmt(r.ci_high, 3)}]
                  </td>
                  <td className="num">{fmt(r.r_squared, 5)}</td>
                  <td className="num">{fmtPct(r.fill_fraction)}</td>
                  <td className="num">{r.reference !== null ? fmt(r.reference) : '—'}</td>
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
              height={260}
              series={result.rows.map((r, i) => ({
                key: String(i),
                label: r.label,
                rows: r.rows,
                dimension: r.dimension,
                intercept: interceptThroughMean(r.rows, r.dimension)
              }))}
            />
          </div>
        </Box>
        <Box title={t('research.cmp.masks')}>
          <div className="grid grid-cols-2 gap-1.5 p-2 sm:grid-cols-3 xl:grid-cols-2">
            {result.rows.map((r, i) => (
              <figure key={i} className="min-w-0">
                {r.mask_png ? (
                  <img
                    src={r.mask_png}
                    alt={`${t('research.mask')}: ${r.label}`}
                    className="w-full border bg-black"
                    style={{ borderColor: SERIES_COLORS[i % SERIES_COLORS.length], imageRendering: 'pixelated' }}
                  />
                ) : (
                  <div className="flex aspect-square items-center justify-center border border-dashed border-ff-line text-[10px] text-ff-mute">
                    {t('research.maskNotStored')}
                  </div>
                )}
                <figcaption className="mt-0.5 truncate text-[10px] text-ff-dim" title={r.label}>
                  {r.label}
                </figcaption>
              </figure>
            ))}
          </div>
          <p className="px-2 pb-2 text-[10px] text-ff-mute">{t('research.maskCaption')}</p>
        </Box>
      </div>
    </div>
  );
}
