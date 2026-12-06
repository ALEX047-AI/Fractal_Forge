/** Research Lab · Experiments: saved measurements, reproducibility check, export. */
import { useEffect, useRef, useState } from 'react';
import { FileJson, FileSpreadsheet, FlaskConical, RefreshCw, Square, Trash2 } from 'lucide-react';
import { api, downloadBlob, downloadCsv, isAbort, errorText } from '../../api/client';
import type { MeasureResult, SavedExperiment } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, Chip, EmptyState, IconButton, KeyValue, Note, Progress } from '../ui';
import { cn } from '../../lib/cn';
import {
  compareJob,
  compareMeasure,
  fmt,
  fmtSigned,
  jobCsvRows,
  measureCsvMeta,
  measureCsvRows,
  slug,
  stamp,
  type JobResult,
  type ReproReport
} from './lib';
import { JobBar, MeasureResultView, Methodology, Workspace } from './parts';
import { useJob } from './useJob';
import { CompareView, ResolutionView, SensitivityView } from './views';

const JOB_KINDS = new Set(['resolution', 'sensitivity', 'compare']);

function isMeasureResult(r: unknown): r is MeasureResult {
  const x = r as MeasureResult | null;
  return !!x && typeof x.dimension === 'number' && Array.isArray(x.rows) && Array.isArray(x.ci95);
}
function isJobResult(r: unknown): r is JobResult {
  const x = r as JobResult | null;
  return !!x && JOB_KINDS.has((x as { kind?: string }).kind || '') && Array.isArray(x.rows);
}
function canRerun(e: SavedExperiment): boolean {
  if (e.kind === 'measure') return typeof e.config.fractal === 'string' && typeof e.config.width === 'number';
  if (JOB_KINDS.has(e.kind)) return e.config.kind === e.kind;
  return false;
}

export default function ExperimentsTab() {
  const { t, lang, experiments, deleteExperiment, askConfirm, notify } = useFF();
  const [selId, setSelId] = useState<string | null>(null);
  const sel = experiments.find((e) => e.id === selId) ?? (experiments.length ? experiments[0] : null);
  const [repro, setRepro] = useState<{ id: string; report: ReproReport; newD: number | null } | null>(null);
  const [measuring, setMeasuring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const job = useJob<JobResult>();

  useEffect(() => () => ctrl.current?.abort(), []);
  const { running: jobRunning, reset: resetJob } = job;
  useEffect(() => {
    setError(null);
    if (!jobRunning) resetJob();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.id]);

  const rerun = async (e: SavedExperiment) => {
    setError(null);
    setRepro(null);
    if (e.kind === 'measure') {
      const c = new AbortController();
      ctrl.current = c;
      setMeasuring(true);
      try {
        const r = await api.measure(e.config, c.signal);
        if (!isMeasureResult(e.result)) throw new Error(t('research.exp.noStoredResult'));
        setRepro({ id: e.id, report: compareMeasure(e.result, r), newD: r.dimension });
      } catch (err) {
        if (!isAbort(err)) setError(errorText(err));
      } finally {
        setMeasuring(false);
        ctrl.current = null;
      }
      return;
    }
    const final = await job.run(() => api.researchJob(e.config));
    if (final?.status === 'completed' && final.result) {
      if (!isJobResult(e.result)) {
        setError(t('research.exp.noStoredResult'));
        return;
      }
      setRepro({ id: e.id, report: compareJob(e.result, final.result), newD: null });
    }
  };

  const exportCsv = async (e: SavedExperiment) => {
    try {
      const base = `${slug(e.name, 40)}_${stamp()}.csv`;
      if (isMeasureResult(e.result))
        await downloadCsv(measureCsvRows(e.result), base, {
          experiment: e.name,
          kind: e.kind,
          ...measureCsvMeta(e.result, e.config)
        });
      else if (isJobResult(e.result))
        await downloadCsv(jobCsvRows(e.result), base, { experiment: e.name, kind: e.kind, request: e.config });
      else notify(t('research.exp.noRows'), 'warn');
    } catch (err) {
      notify(errorText(err), 'err');
    }
  };
  const exportJson = (e: SavedExperiment) =>
    downloadBlob(
      new Blob([JSON.stringify({ schema: 'fractalforge.experiment.v1', ...e }, null, 2)], { type: 'application/json' }),
      `${slug(e.name, 40)}_${stamp()}.json`
    );

  const list = (
    <div>
      <div className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
          {t('research.exp.saved')}
        </span>
        <Chip>{experiments.length}</Chip>
      </div>
      {experiments.length === 0 ? (
        <EmptyState title={t('research.exp.none')} description={t('research.exp.noneHint')} />
      ) : (
        experiments.map((e) => {
          const r = e.result;
          const d = isMeasureResult(r) ? r.dimension : null;
          return (
            <div
              key={e.id}
              className={cn(
                'flex items-start gap-1 border-b border-ff-line/60 px-2 py-1.5',
                sel?.id === e.id ? 'bg-ff-accent/10' : 'hover:bg-ff-raise'
              )}
            >
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setSelId(e.id)}>
                <div className="truncate text-[11px] text-ff-ink" title={e.name}>
                  {e.name}
                </div>
                <div className="flex gap-2 font-mono text-[9.5px] text-ff-mute">
                  <span>
                    {t(
                      `research.exp.kind.${JOB_KINDS.has(e.kind) || e.kind === 'measure' || e.kind === 'image' ? e.kind : 'other'}`
                    )}
                  </span>
                  {d !== null ? <span>D̂ {fmt(d, 4)}</span> : null}
                  <span>{new Date(e.ts).toLocaleString(lang === 'en' ? 'en-GB' : 'ru-RU')}</span>
                </div>
              </button>
              <IconButton
                icon={Trash2}
                label={t('common.delete')}
                onClick={() =>
                  askConfirm({
                    title: t('research.exp.deleteTitle'),
                    message: e.name,
                    danger: true,
                    confirmLabel: t('common.delete'),
                    onConfirm: () => {
                      deleteExperiment(e.id);
                      if (selId === e.id) setSelId(null);
                    }
                  })
                }
              />
            </div>
          );
        })
      )}
    </div>
  );

  const busy = measuring || job.running;
  const rerunnable = sel ? canRerun(sel) : false;

  return (
    <Workspace config={list}>
      {!sel ? (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState icon={FlaskConical} title={t('research.exp.none')} description={t('research.exp.noneHint')} />
        </section>
      ) : (
        <>
          <section className="border border-ff-line bg-ff-panel">
            <header className="flex flex-wrap items-center gap-2 border-b border-ff-line px-2.5 py-1.5">
              <h3 className="min-w-0 flex-1 truncate text-[12px] font-medium text-ff-ink" title={sel.name}>
                {sel.name}
              </h3>
              <Button
                size="xs"
                variant="cyan"
                icon={RefreshCw}
                onClick={() => rerun(sel)}
                disabled={busy || !rerunnable}
                title={
                  rerunnable
                    ? t('research.exp.rerunHint')
                    : sel.kind === 'image'
                      ? t('research.exp.imageNoRerun')
                      : t('research.exp.cannotRerun')
                }
              >
                {t('research.exp.rerun')}
              </Button>
              {measuring ? (
                <Button size="xs" variant="danger" icon={Square} onClick={() => ctrl.current?.abort()}>
                  {t('common.cancel')}
                </Button>
              ) : null}
              <Button size="xs" variant="ghost" icon={FileSpreadsheet} onClick={() => exportCsv(sel)}>
                CSV
              </Button>
              <Button size="xs" variant="ghost" icon={FileJson} onClick={() => exportJson(sel)}>
                JSON
              </Button>
            </header>
            <div className="grid gap-x-6 px-2.5 py-1 sm:grid-cols-2">
              <KeyValue label={t('research.exp.kind')} value={sel.kind} />
              <KeyValue
                label={t('common.date')}
                value={new Date(sel.ts).toLocaleString(lang === 'en' ? 'en-GB' : 'ru-RU')}
              />
            </div>
            {measuring ? (
              <div className="px-2.5 pb-2">
                <Progress value={1} tone="cyan" className="ff-pulse" />
              </div>
            ) : null}
            {JOB_KINDS.has(sel.kind) && (job.running || job.job) ? (
              <div className="px-2.5 pb-2">
                <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
              </div>
            ) : null}
          </section>

          {error ? (
            <Note tone="err">
              {t('research.error')}: {error}
            </Note>
          ) : null}

          {repro?.id === sel.id ? (
            <section
              className={cn(
                'border px-2.5 py-2',
                repro.report.identical ? 'border-ff-ok/50 bg-ff-ok/5' : 'border-ff-warn/50 bg-ff-warn/5'
              )}
            >
              <div className="mb-1 flex items-center gap-2">
                <Chip tone={repro.report.identical ? 'ok' : 'warn'}>
                  {repro.report.identical ? t('research.exp.reproduced') : t('research.exp.notReproduced')}
                </Chip>
                <span className="text-[10.5px] text-ff-mute">{t('research.exp.reproExplain')}</span>
              </div>
              <div className="grid gap-x-6 sm:grid-cols-2">
                <KeyValue
                  label={t('research.exp.sameD')}
                  value={repro.report.sameDimension ? t('common.yes') : t('common.no')}
                />
                <KeyValue
                  label={t('research.exp.sameRows')}
                  value={repro.report.sameRows ? t('common.yes') : t('common.no')}
                />
                {repro.newD !== null && isMeasureResult(sel.result) ? (
                  <>
                    <KeyValue label={t('research.exp.storedD')} value={fmt(sel.result.dimension, 10)} />
                    <KeyValue label={t('research.exp.newD')} value={fmt(repro.newD, 10)} />
                  </>
                ) : null}
                <KeyValue
                  label={t('research.exp.deltaD')}
                  value={repro.report.deltaDimension === null ? '—' : fmtSigned(repro.report.deltaDimension, 12)}
                />
                <KeyValue
                  label={t('research.exp.sameHash')}
                  value={
                    repro.report.sameHash === null ? '—' : repro.report.sameHash ? t('common.yes') : t('common.no')
                  }
                />
              </div>
              {!repro.report.identical ? (
                <p className="mt-1 text-[10.5px] text-ff-warn">{t('research.exp.diffHint')}</p>
              ) : null}
            </section>
          ) : null}

          {isMeasureResult(sel.result) ? (
            <MeasureResultView result={sel.result} />
          ) : isJobResult(sel.result) ? (
            sel.result.kind === 'resolution' ? (
              <ResolutionView result={sel.result} />
            ) : sel.result.kind === 'sensitivity' ? (
              <SensitivityView result={sel.result} />
            ) : (
              <CompareView result={sel.result} />
            )
          ) : (
            <Note tone="warn">{t('research.exp.legacy')}</Note>
          )}

          <details className="border border-ff-line bg-ff-panel">
            <summary className="cursor-pointer px-2.5 py-1.5 text-[10.5px] uppercase tracking-[0.08em] text-ff-mute">
              {t('research.exp.config')}
            </summary>
            <pre className="ff-scroll max-h-[280px] overflow-auto border-t border-ff-line px-2.5 py-2 font-mono text-[10.5px] text-ff-dim">
              {JSON.stringify(sel.config, null, 2)}
            </pre>
          </details>
        </>
      )}
      <Methodology />
    </Workspace>
  );
}
