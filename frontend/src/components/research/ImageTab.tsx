/** Research Lab · Image: box-counting of a binarised uploaded PNG/JPEG. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { FileJson, FileSpreadsheet, ImageUp, Play, Save, Square } from 'lucide-react';
import { api, downloadBlob, downloadCsv, isAbort, errorText } from '../../api/client';
import type { MeasureResult } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, EmptyState, Field, NumberInput, Note, Progress, Select, TextInput, Toggle } from '../ui';
import { defaultBoxSizes, fmt, measureCsvMeta, measureCsvRows, parseRoi, slug, stamp, stripImages } from './lib';
import { ConfigSection, Hint, MeasureResultView, Methodology, Workspace } from './parts';

const MAX_BYTES = 16 * 1024 * 1024; // backend default FF_MAX_UPLOAD

export default function ImageTab() {
  const { t, saveExperiment, notify } = useFF();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [autoThreshold, setAutoThreshold] = useState(true);
  const [threshold, setThreshold] = useState(0.5);
  const [invert, setInvert] = useState(false);
  const [target, setTarget] = useState<'set' | 'boundary'>('set');
  const [roi, setRoi] = useState('');
  const [fitMin, setFitMin] = useState(0);
  const [fitMax, setFitMax] = useState(0);
  const [result, setResult] = useState<MeasureResult | null>(null);
  const [resultCfg, setResultCfg] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview]
  );

  const roiParsed = parseRoi(roi);
  const roiError =
    roiParsed === 'invalid'
      ? t('research.image.roiInvalid')
      : roiParsed && dims && (roiParsed[2] > dims.w || roiParsed[3] > dims.h)
        ? t('research.image.roiOutside', { w: dims.w, h: dims.h })
        : null;
  const side = useMemo(() => {
    if (!dims) return 0;
    if (roiParsed && roiParsed !== 'invalid') return Math.min(roiParsed[2] - roiParsed[0], roiParsed[3] - roiParsed[1]);
    return Math.min(dims.w, dims.h);
  }, [dims, roiParsed]);
  const sizes = useMemo(() => (side ? defaultBoxSizes(side) : []), [side]);
  const fitError = fitMin && fitMax && fitMin >= fitMax ? t('research.fit.order') : null;

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type)) {
      notify(t('research.image.badType'), 'err');
      return;
    }
    if (f.size > MAX_BYTES) {
      notify(t('research.image.tooBig'), 'err');
      return;
    }
    setFile(f);
    setResult(null);
    setResultCfg(null);
    setError(null);
    const url = URL.createObjectURL(f);
    setPreview(url);
    const img = new Image();
    img.onload = () => setDims({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => setDims(null);
    img.src = url;
  };

  const cfg = useMemo(
    () => ({
      file: file?.name ?? null,
      threshold: autoThreshold ? 'auto (Otsu)' : threshold,
      invert,
      target,
      roi: roiParsed && roiParsed !== 'invalid' ? roiParsed : null,
      fit_min: fitMin || null,
      fit_max: fitMax || null
    }),
    [file, autoThreshold, threshold, invert, target, roiParsed, fitMin, fitMax]
  );
  const stale = !!resultCfg && JSON.stringify(resultCfg) !== JSON.stringify(cfg);

  const run = async () => {
    if (!file) return;
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    const form = new FormData();
    form.append('file', file);
    if (!autoThreshold) form.append('threshold', String(threshold));
    form.append('invert', invert ? 'true' : 'false');
    form.append('target', target);
    if (roiParsed && roiParsed !== 'invalid') form.append('roi', roiParsed.join(','));
    if (fitMin) form.append('fit_min', String(fitMin));
    if (fitMax) form.append('fit_max', String(fitMax));
    setRunning(true);
    setError(null);
    const sent = cfg;
    try {
      const r = await api.measureImage(form, c.signal);
      setResult(r);
      setResultCfg(sent);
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

  const baseName = `image_${slug(file?.name.replace(/\.[^.]+$/, '') || 'upload', 32)}_${target}`;
  const save = () => {
    if (!result || !file) return;
    saveExperiment({
      name: `${t('research.image.expName')} · ${file.name} · ${t(`research.target.${result.target}`)} · D̂ ${fmt(result.dimension, 4)}`,
      kind: 'image',
      config: { ...(resultCfg || {}), ...result.config },
      result: stripImages(result)
    });
    notify(t('research.savedExp'), 'ok');
  };
  const exportCsv = async () => {
    if (!result) return;
    try {
      await downloadCsv(measureCsvRows(result), `${baseName}_${stamp()}.csv`, {
        file: file?.name,
        ...measureCsvMeta(result, result.config)
      });
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };
  const exportJson = () => {
    if (!result) return;
    const data = {
      schema: 'fractalforge.image-measure.v1',
      file: file?.name,
      request: resultCfg,
      result: stripImages(result)
    };
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      `${baseName}_${stamp()}.json`
    );
  };

  const sizeOptions = [
    { value: '0', label: t('research.fit.auto') },
    ...sizes.map((s) => ({ value: String(s), label: `${s} px` }))
  ];
  const blocked = !file || !!roiError || !!fitError;

  const config = (
    <>
      <ConfigSection title={t('research.image.file')}>
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg"
          className="hidden"
          aria-label={t('research.image.choose')}
          onChange={(e) => {
            pick(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <div
          className="flex cursor-pointer flex-col items-center justify-center gap-1 border border-dashed border-ff-line bg-ff-bg/60 px-2 py-3 text-center text-[11px] text-ff-mute hover:border-ff-accent/60"
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click();
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            pick(e.dataTransfer.files.item(0) ?? undefined);
          }}
        >
          <ImageUp size={18} aria-hidden />
          <span>{file ? file.name : t('research.image.drop')}</span>
          {file && dims ? (
            <span className="font-mono text-[10px]">
              {dims.w}×{dims.h} · {(file.size / 1024).toFixed(0)} KB
            </span>
          ) : null}
        </div>
        {preview ? (
          <img
            src={preview}
            alt={t('research.image.source')}
            className="max-h-[140px] w-full border border-ff-line bg-black object-contain"
          />
        ) : null}
      </ConfigSection>
      <ConfigSection title={t('research.image.binarise')}>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-ff-dim">{t('research.image.autoThreshold')}</span>
          <Toggle checked={autoThreshold} onChange={setAutoThreshold} label={t('research.image.autoThreshold')} />
        </div>
        <Field label={t('research.image.threshold')} hint="0–1">
          <NumberInput
            value={threshold}
            onChange={setThreshold}
            min={0}
            max={1}
            step={0.01}
            disabled={autoThreshold}
            ariaLabel={t('research.image.threshold')}
          />
        </Field>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-ff-dim">{t('research.image.invert')}</span>
          <Toggle checked={invert} onChange={setInvert} label={t('research.image.invert')} />
        </div>
        <Hint>{t('research.image.binHelp')}</Hint>
        <Field label={t('research.target')}>
          <Select
            value={target}
            onChange={setTarget}
            ariaLabel={t('research.target')}
            options={[
              { value: 'set', label: t('research.image.targetSet') },
              { value: 'boundary', label: t('research.image.targetBoundary') }
            ]}
          />
        </Field>
        <Field label={t('research.image.roi')} hint="x0,y0,x1,y1">
          <TextInput
            value={roi}
            onChange={(e) => setRoi(e.target.value)}
            placeholder={t('research.image.roiPlaceholder')}
            mono
            aria-invalid={!!roiError}
          />
        </Field>
        {roiError ? <Note tone="err">{roiError}</Note> : null}
      </ConfigSection>
      <ConfigSection title={t('research.cfg.fit')}>
        <div className="grid grid-cols-2 gap-1.5">
          <Field label={t('research.fit.min')}>
            <Select
              value={String(fitMin)}
              onChange={(v) => setFitMin(Number(v))}
              options={sizeOptions}
              ariaLabel={t('research.fit.min')}
              disabled={!sizes.length}
            />
          </Field>
          <Field label={t('research.fit.max')}>
            <Select
              value={String(fitMax)}
              onChange={(v) => setFitMax(Number(v))}
              options={sizeOptions}
              ariaLabel={t('research.fit.max')}
              disabled={!sizes.length}
            />
          </Field>
        </div>
        {fitError ? <Note tone="err">{fitError}</Note> : null}
        <div className="flex gap-1.5">
          <Button
            variant="primary"
            size="md"
            className="flex-1"
            icon={Play}
            onClick={run}
            disabled={running || blocked}
            title={!file ? t('research.image.needFile') : roiError || fitError || undefined}
          >
            {result ? t('research.rerun') : t('research.run')}
          </Button>
          <Button
            size="md"
            variant="danger"
            icon={Square}
            onClick={() => ctrl.current?.abort()}
            disabled={!running}
            title={running ? t('research.stopHint') : t('research.notRunning')}
          >
            {t('common.cancel')}
          </Button>
        </div>
        {running ? <Progress value={1} tone="cyan" className="ff-pulse" /> : null}
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      <Note tone="warn">{t('research.image.sensitivity')}</Note>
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
            icon={ImageUp}
            title={t('research.image.emptyTitle')}
            description={t('research.image.emptyText')}
          />
        </section>
      )}
      <Methodology extra={<li>{t('research.method.image')}</li>} />
    </Workspace>
  );
}
