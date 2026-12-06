/** Reference experiments: known ground-truth parameters → recovered by the search. */
import { useState } from 'react';
import { Check, FlaskConical, Play, X } from 'lucide-react';
import { inverseApi, type BenchmarkResult } from '../../api/inverse';
import { useFF } from '../../lib/store';
import { ConfigSection, Hint, JobBar } from '../research/parts';
import { useJob } from '../research/useJob';
import { Button, Chip, EmptyState, Note, Toggle } from '../ui';
import { brief, fmtComplex, fmtNum, fmtPct } from './lib';

function baselineText(b: unknown): string {
  if (!b || typeof b !== 'object') return brief(b);
  const o = b as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' ? v : null);
  return `IoU ${fmtPct(n(o.iou), 1)} · |Δc| ${fmtNum(n(o.param_error), 4)} · loss ${fmtNum(n(o.loss), 4)}`;
}

function SummaryView({ summary }: { summary: unknown }) {
  const { t } = useFF();
  if (!summary || typeof summary !== 'object')
    return <p className="font-mono text-[11px] text-ff-dim">{brief(summary, 600)}</p>;
  const s = summary as Record<string, unknown>;
  return (
    <div className="space-y-1 text-[11px] text-ff-dim">
      {typeof s.passed === 'number' ? (
        <div>{t('inverse.bench.passed', { ok: s.passed, n: brief(s.total) })}</div>
      ) : null}
      {typeof s.beats_baseline === 'number' ? (
        <div>{t('inverse.bench.beats', { k: s.beats_baseline, n: brief(s.compared_with_baseline) })}</div>
      ) : null}
      {s.settings ? <div className="font-mono text-[10px] text-ff-mute">{brief(s.settings, 400)}</div> : null}
      <div className="font-mono text-[10px] text-ff-mute">
        {[s.engine_version, s.machine, typeof s.python === 'string' ? `Python ${s.python}` : null]
          .filter((x) => typeof x === 'string' && x)
          .join(' · ')}
      </div>
    </div>
  );
}

export default function Benchmarks() {
  const { t, label } = useFF();
  const [quick, setQuick] = useState(true);
  const job = useJob<BenchmarkResult>();
  const [result, setResult] = useState<BenchmarkResult | null>(null);

  const run = async () => {
    const final = await job.run(() => inverseApi.benchmarkJob(quick));
    if (final?.status === 'completed' && final.result) setResult(final.result);
  };

  const rows = result?.experiments || [];
  const ok = rows.filter((r) => r.success).length;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="ff-scroll order-2 min-w-0 flex-1 space-y-2 p-2 lg:order-1 lg:overflow-y-auto">
        <Note tone="info">{t('inverse.bench.intro')}</Note>
        {!result ? (
          <section className="border border-ff-line bg-ff-panel">
            <EmptyState
              icon={FlaskConical}
              title={t('inverse.bench.emptyTitle')}
              description={t('inverse.bench.emptyText')}
              action={
                <Button variant="primary" size="sm" icon={Play} onClick={run} disabled={job.running}>
                  {t('inverse.bench.run')}
                </Button>
              }
            />
          </section>
        ) : (
          <>
            <section className="border border-ff-line bg-ff-panel">
              <header className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
                <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
                  {t('inverse.bench.table')}
                </span>
                <Chip tone={ok === rows.length ? 'ok' : 'warn'}>
                  {t('inverse.bench.passed', { ok, n: rows.length })}
                </Chip>
              </header>
              <div className="ff-scroll overflow-x-auto">
                <table className="ff-table">
                  <thead>
                    <tr>
                      <th>id</th>
                      <th>{t('inverse.bench.title')}</th>
                      <th>{t('inverse.bench.truth')}</th>
                      <th>{t('inverse.bench.recovered')}</th>
                      <th className="num">{t('inverse.bench.paramError')}</th>
                      <th className="num">IoU</th>
                      <th>{t('inverse.bench.success')}</th>
                      <th>{t('inverse.bench.criterion')}</th>
                      <th className="num">{t('inverse.evals')}</th>
                      <th className="num">{t('inverse.bench.time')}</th>
                      <th>{t('inverse.baseline')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.id}>
                        <td className="font-mono text-[10.5px]">{r.id}</td>
                        <td>{typeof r.title === 'string' ? r.title : label(r.title)}</td>
                        <td className="whitespace-nowrap font-mono text-[10.5px]">{fmtComplex(r.truth)}</td>
                        <td className="whitespace-nowrap font-mono text-[10.5px]">{fmtComplex(r.recovered)}</td>
                        <td className="num whitespace-nowrap">{fmtNum(r.param_error, 4)}</td>
                        <td className="num whitespace-nowrap">{fmtPct(r.iou, 1)}</td>
                        <td>
                          {r.success ? (
                            <Chip tone="ok">
                              <Check size={11} aria-hidden /> {t('common.yes')}
                            </Chip>
                          ) : (
                            <Chip tone="err">
                              <X size={11} aria-hidden /> {t('common.no')}
                            </Chip>
                          )}
                        </td>
                        <td className="max-w-[220px] text-[10.5px] text-ff-dim">{r.criterion}</td>
                        <td className="num">{r.evaluations}</td>
                        <td className="num whitespace-nowrap">{fmtNum(r.elapsed_s, 2)} s</td>
                        <td className="whitespace-nowrap font-mono text-[10.5px]">{baselineText(r.baseline)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            {result.summary !== undefined && result.summary !== null ? (
              <section className="border border-ff-line bg-ff-panel p-2.5">
                <div className="mb-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
                  {t('inverse.bench.summary')}
                </div>
                <SummaryView summary={result.summary} />
                {result.criteria && typeof result.criteria === 'object' ? (
                  <>
                    <div className="mb-0.5 mt-2 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
                      {t('inverse.bench.criteria')}
                    </div>
                    <ul className="list-disc space-y-0.5 pl-4 text-[10.5px] text-ff-dim">
                      {Object.entries(result.criteria as Record<string, unknown>).map(([k, v]) => (
                        <li key={k}>
                          <span className="font-mono text-ff-mute">{k}</span>: {brief(v, 300)}
                        </li>
                      ))}
                    </ul>
                  </>
                ) : null}
              </section>
            ) : null}
          </>
        )}
      </div>
      <aside className="ff-scroll order-1 w-full shrink-0 border-b border-ff-line bg-ff-panel lg:order-2 lg:w-[300px] lg:overflow-y-auto lg:border-b-0 lg:border-l">
        <ConfigSection title={t('inverse.bench.run')}>
          <div className="flex items-center justify-between gap-2 text-[11px] text-ff-dim">
            <span>{t('inverse.bench.quick')}</span>
            <Toggle checked={quick} onChange={setQuick} label={t('inverse.bench.quick')} disabled={job.running} />
          </div>
          <Hint>{t('inverse.bench.quickHint')}</Hint>
          <Button variant="primary" size="md" className="w-full" icon={Play} onClick={run} disabled={job.running}>
            {t('inverse.bench.run')}
          </Button>
          <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
          {job.running && job.job?.message ? <Hint>{job.job.message}</Hint> : null}
        </ConfigSection>
      </aside>
    </div>
  );
}
