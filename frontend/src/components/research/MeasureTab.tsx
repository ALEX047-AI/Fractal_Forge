/** Research Lab · Measure: box-counting of the current Studio fractal or a catalogue family. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileJson, FileSpreadsheet, Play, Ruler, Save, Square } from 'lucide-react';
import { api, downloadBlob, downloadCsv, isAbort, errorText } from '../../api/client';
import type { MeasureResult, ResearchTarget } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, EmptyState, Field, NumberInput, Note, Progress, Select } from '../ui';
import {
  defaultBoxSizes,
  effectiveFitRange,
  fmt,
  measureCsvMeta,
  measureCsvRows,
  scalesInRange,
  slug,
  stamp,
  stripImages
} from './lib';
import { ConfigSection, Hint, MeasureResultView, Methodology, SourceField, TargetField, Workspace } from './parts';
import { useSourceParams, type SourceId } from './hooks';

const RESOLUTIONS = [256, 512, 768, 1024, 1536, 2048, 3072, 4096];

export default function MeasureTab() {
  const { t, label, spec, saveExperiment, notify } = useFF();
  const [source, setSource] = useState<SourceId>('studio');
  const [target, setTarget] = useState<ResearchTarget>('boundary');
  const [res, setRes] = useState(1024);
  const [fitMin, setFitMin] = useState(0);
  const [fitMax, setFitMax] = useState(0);
  const [offsets, setOffsets] = useState(1);
  const [result, setResult] = useState<MeasureResult | null>(null);
  const [resultBody, setResultBody] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const params = useSourceParams(source);

  useEffect(() => () => ctrl.current?.abort(), []);

  const sizes = useMemo(() => defaultBoxSizes(res), [res]);
  useEffect(() => {
    // keep the fit range inside the available scales when the resolution changes
    if (fitMin && !sizes.includes(fitMin)) setFitMin(0);
    if (fitMax && !sizes.includes(fitMax)) setFitMax(0);
  }, [sizes, fitMin, fitMax]);

  const lo = fitMin || null;
  const hi = fitMax || null;
  const nScales = scalesInRange(res, lo, hi);
  const rangeError =
    lo !== null && hi !== null && lo >= hi
      ? t('research.fit.order')
      : nScales < 3
        ? t('research.fit.tooFew', { n: nScales })
        : null;

  const body = useMemo(
    () => ({
      ...params,
      width: res,
      height: res,
      target,
      fit_min: lo,
      fit_max: hi,
      offsets
    }),
    [params, res, target, lo, hi, offsets]
  );
  const stale = !!resultBody && JSON.stringify(resultBody) !== JSON.stringify(body);

  const run = async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setRunning(true);
    setError(null);
    const sent = body;
    try {
      const r = await api.measure(sent, c.signal);
      setResult(r);
      setResultBody(sent);
    } catch (e) {
      if (isAbort(e)) notify(t('research.cancelled'), 'warn');
      else setError(errorText(e));
    } finally {
      if (ctrl.current === c) {
        ctrl.current = null;
        setRunning(false);
      }
    }
  };
  const cancel = () => ctrl.current?.abort();

  const familyName = label(spec(params.fractal)?.name) || params.fractal;
  const baseName =
    result && resultBody
      ? `${typeof resultBody.fractal === 'string' ? resultBody.fractal : 'fractal'}_${result.target}_${String(resultBody.width)}px`
      : 'measure';

  const save = () => {
    if (!result || !resultBody) return;
    saveExperiment({
      name: `${familyName} · ${t(`research.target.${result.target}`)} · ${String(resultBody.width)}px · D̂ ${fmt(result.dimension, 4)}`,
      kind: 'measure',
      config: resultBody,
      result: stripImages(result)
    });
    notify(t('research.savedExp'), 'ok');
  };
  const exportCsv = async () => {
    if (!result || !resultBody) return;
    try {
      await downloadCsv(
        measureCsvRows(result),
        `${slug(baseName)}_${stamp()}.csv`,
        measureCsvMeta(result, result.config)
      );
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };
  const exportJson = () => {
    if (!result || !resultBody) return;
    const data = { schema: 'fractalforge.measure.v1', request: resultBody, result: stripImages(result) };
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      `${slug(baseName)}_${stamp()}.json`
    );
  };

  const sizeOptions = [
    { value: '0', label: t('research.fit.auto') },
    ...sizes.map((s) => ({ value: String(s), label: `${s} px` }))
  ];

  const config = (
    <>
      <ConfigSection title={t('research.cfg.object')}>
        <SourceField value={source} onChange={setSource} />
        <TargetField value={target} onChange={setTarget} />
      </ConfigSection>
      <ConfigSection title={t('research.cfg.raster')}>
        <Field label={t('research.resolution')} hint={`${((res * res) / 1e6).toFixed(2)} MP`}>
          <Select
            value={String(res)}
            onChange={(v) => setRes(Number(v))}
            ariaLabel={t('research.resolution')}
            options={RESOLUTIONS.map((r) => ({ value: String(r), label: `${r} × ${r}` }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-1.5">
          <Field label={t('research.fit.min')}>
            <Select
              value={String(fitMin)}
              onChange={(v) => setFitMin(Number(v))}
              options={sizeOptions}
              ariaLabel={t('research.fit.min')}
            />
          </Field>
          <Field label={t('research.fit.max')}>
            <Select
              value={String(fitMax)}
              onChange={(v) => setFitMax(Number(v))}
              options={sizeOptions}
              ariaLabel={t('research.fit.max')}
            />
          </Field>
        </div>
        <Hint>
          {t('research.fit.help', {
            n: nScales,
            list: sizes.join(', '),
            lo: effectiveFitRange(res, lo, hi)[0],
            hi: effectiveFitRange(res, lo, hi)[1]
          })}
        </Hint>
        {!lo && !hi ? <Hint>{t('research.fit.autoHelp')}</Hint> : null}
        <Field label={t('research.offsets')} hint="1–8">
          <NumberInput
            value={offsets}
            onChange={setOffsets}
            min={1}
            max={8}
            integer
            ariaLabel={t('research.offsets')}
          />
        </Field>
        <Hint>{t('research.offsets.help')}</Hint>
        {rangeError ? <Note tone="err">{rangeError}</Note> : null}
      </ConfigSection>
      <ConfigSection title={t('research.cfg.run')}>
        <div className="flex gap-1.5">
          <Button
            variant="primary"
            size="md"
            className="flex-1"
            icon={Play}
            onClick={run}
            disabled={running || !!rangeError}
            title={rangeError || undefined}
          >
            {result ? t('research.rerun') : t('research.run')}
          </Button>
          <Button
            size="md"
            variant="danger"
            icon={Square}
            onClick={cancel}
            disabled={!running}
            title={running ? t('research.stopHint') : t('research.notRunning')}
          >
            {t('common.cancel')}
          </Button>
        </div>
        {running ? <Progress value={1} tone="cyan" className="ff-pulse" /> : null}
        {running ? <Hint>{t('research.measuring')}</Hint> : null}
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      {error ? (
        <Note tone="err">
          {t('research.error')}: {error}
        </Note>
      ) : null}
      {result ? (
        <MeasureResultView
          result={result}
          stale={stale}
          actions={
            <>
              <Button size="xs" variant="ghost" icon={Save} onClick={save}>
                {t('research.saveExp')}
              </Button>
              <Button size="xs" variant="ghost" icon={FileSpreadsheet} onClick={exportCsv}>
                CSV
              </Button>
              <Button size="xs" variant="ghost" icon={FileJson} onClick={exportJson}>
                JSON
              </Button>
            </>
          }
        />
      ) : (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState
            icon={Ruler}
            title={t('research.measure.emptyTitle')}
            description={t('research.measure.emptyText')}
            action={
              <Button variant="primary" size="sm" icon={Play} onClick={run} disabled={running || !!rangeError}>
                {t('research.run')}
              </Button>
            }
          />
        </section>
      )}
      <Methodology />
    </Workspace>
  );
}
