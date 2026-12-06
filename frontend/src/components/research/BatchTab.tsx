/** Research Lab · Batch: several images analysed with shared parameters as one background job. */
import { downloadUrl, errorText } from '../../api/client';
import { useRef, useState } from 'react';
import { FileJson, FileSpreadsheet, Images, Play, Save, Trash2, X } from 'lucide-react';
import { useFF } from '../../lib/store';
import { Button, EmptyState, Field, IconButton, NumberInput, Note, Select, TextInput, Toggle } from '../ui';
import { batchApi } from './batchApi';
import type { BatchParams, BatchResult } from './batchLib';
import { ACCEPT, MAX_BATCH_FILES, acceptFiles, paramsError } from './batchLib';
import { BatchResultView } from './batchViews';
import { fmt } from './lib';
import { ConfigSection, Hint, JobBar, Methodology, Workspace } from './parts';
import { useJob } from './useJob';

export const STUDIES_CHANGED = 'ff-research-studies-changed';
const FIT_SIZES = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];

export default function BatchTab() {
  const { t, notify } = useFF();
  const [files, setFiles] = useState<File[]>([]);
  const [auto, setAuto] = useState(true);
  const [threshold, setThreshold] = useState(0.5);
  const [invert, setInvert] = useState(false);
  const [target, setTarget] = useState<'set' | 'boundary'>('set');
  const [fitMin, setFitMin] = useState(0);
  const [fitMax, setFitMax] = useState(0);
  const [offsets, setOffsets] = useState(1);
  const [result, setResult] = useState<{ jobId: string; res: BatchResult } | null>(null);
  const [name, setName] = useState('');
  const [saved, setSaved] = useState<{ batchId: string; id: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const job = useJob<BatchResult>();

  const params: BatchParams = {
    threshold_mode: auto ? 'otsu' : 'fixed',
    threshold: auto ? null : threshold,
    invert,
    target,
    fit_min: fitMin || null,
    fit_max: fitMax || null,
    offsets
  };
  const pErr = paramsError(params);

  const add = (list: FileList | null | undefined) => {
    if (!list?.length) return;
    const { accepted, rejected } = acceptFiles(files, Array.from(list));
    if (accepted.length) setFiles((prev) => [...prev, ...accepted]);
    for (const r of rejected)
      notify(`${r.name}: ${t(`research.batch.reject.${r.reason}`, { max: MAX_BATCH_FILES })}`, 'err');
  };

  const start = async () => {
    const sent = files;
    const final = await job.run(() => batchApi.submit(sent, params));
    if (final?.status === 'completed' && final.result) {
      setResult({ jobId: final.id, res: final.result });
      setSaved(null);
      if (!name.trim()) setName(`${t('research.batch.defaultName')} · ${new Date().toLocaleString()}`);
    }
  };

  const save = async () => {
    if (!result) return;
    setSaving(true);
    try {
      const s = await batchApi.save(result.res.batch_id, name.trim() || t('research.batch.defaultName'));
      setSaved({ batchId: result.res.batch_id, id: s.id });
      notify(t('research.studies.saved'), 'ok');
      window.dispatchEvent(new Event(STUDIES_CHANGED));
    } catch (e) {
      notify(errorText(e), 'err');
    } finally {
      setSaving(false);
    }
  };

  const download = async (url: string, fallback: string) => {
    try {
      await downloadUrl(url, fallback);
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };

  const fitOptions = [
    { value: '0', label: t('research.fit.auto') },
    ...FIT_SIZES.map((s) => ({ value: String(s), label: `${s} px` }))
  ];

  const config = (
    <>
      <ConfigSection
        title={t('research.batch.files')}
        right={
          <span className="font-mono text-[10px] text-ff-mute">
            {files.length}/{MAX_BATCH_FILES}
          </span>
        }
      >
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          aria-label={t('research.batch.choose')}
          onChange={(e) => {
            add(e.target.files);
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
            add(e.dataTransfer.files);
          }}
        >
          <Images size={18} aria-hidden />
          <span>{t('research.batch.drop')}</span>
        </div>
        {files.length ? (
          <ul className="space-y-0.5">
            {files.map((f, i) => (
              <li
                key={`${f.name}-${f.size}-${i}`}
                className="flex items-center gap-1 border border-ff-line bg-ff-bg/50 px-1.5 py-0.5 text-[10.5px]"
              >
                <span className="min-w-0 flex-1 truncate text-ff-dim" title={f.name}>
                  {f.name}
                </span>
                <span className="font-mono text-[10px] text-ff-mute">{(f.size / 1024).toFixed(0)} KB</span>
                <IconButton
                  icon={X}
                  label={t('common.remove')}
                  size={12}
                  onClick={() => setFiles((prev) => prev.filter((_, k) => k !== i))}
                />
              </li>
            ))}
          </ul>
        ) : (
          <Hint>{t('research.batch.formats')}</Hint>
        )}
        {files.length ? (
          <Button size="xs" variant="ghost" icon={Trash2} onClick={() => setFiles([])}>
            {t('research.batch.clear')}
          </Button>
        ) : null}
      </ConfigSection>
      <ConfigSection title={t('research.image.binarise')}>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-ff-dim">{t('research.image.autoThreshold')}</span>
          <Toggle checked={auto} onChange={setAuto} label={t('research.image.autoThreshold')} />
        </div>
        <Field label={t('research.image.threshold')} hint="0–1">
          <NumberInput
            value={threshold}
            onChange={setThreshold}
            min={0.01}
            max={0.99}
            step={0.01}
            disabled={auto}
            ariaLabel={t('research.image.threshold')}
          />
        </Field>
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-ff-dim">{t('research.image.invert')}</span>
          <Toggle checked={invert} onChange={setInvert} label={t('research.image.invert')} />
        </div>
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
        <Hint>{t('research.batch.binHelp')}</Hint>
      </ConfigSection>
      <ConfigSection title={t('research.cfg.fit')}>
        <div className="grid grid-cols-2 gap-1.5">
          <Field label={t('research.fit.min')}>
            <Select
              value={String(fitMin)}
              onChange={(v) => setFitMin(Number(v))}
              options={fitOptions}
              ariaLabel={t('research.fit.min')}
            />
          </Field>
          <Field label={t('research.fit.max')}>
            <Select
              value={String(fitMax)}
              onChange={(v) => setFitMax(Number(v))}
              options={fitOptions}
              ariaLabel={t('research.fit.max')}
            />
          </Field>
        </div>
        <Field label={t('research.batch.offsets')} hint="1–8">
          <NumberInput
            value={offsets}
            onChange={(v) => setOffsets(Math.max(1, Math.min(8, Math.round(v))))}
            min={1}
            max={8}
            step={1}
            integer
            ariaLabel={t('research.batch.offsets')}
          />
        </Field>
        <Hint>{t('research.batch.fitHelp')}</Hint>
        {pErr ? <Note tone="err">{t(pErr)}</Note> : null}
      </ConfigSection>
      <ConfigSection title={t('research.cfg.run')}>
        <Button
          variant="primary"
          size="md"
          className="w-full"
          icon={Play}
          onClick={start}
          disabled={job.running || !files.length || !!pErr}
          title={!files.length ? t('research.batch.needFiles') : pErr ? t(pErr) : undefined}
        >
          {t('research.batch.run', { n: files.length })}
        </Button>
        <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      <Note tone="warn">{t('research.batch.disclaimer')}</Note>
      {result ? (
        <>
          <section className="flex flex-wrap items-end gap-1.5 border border-ff-line bg-ff-panel px-2.5 py-1.5">
            <div className="min-w-[220px] flex-1">
              <Field label={t('research.studies.name')}>
                <TextInput
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  aria-label={t('research.studies.name')}
                />
              </Field>
            </div>
            <Button
              size="sm"
              variant="primary"
              icon={Save}
              onClick={save}
              disabled={saving || saved?.batchId === result.res.batch_id || !result.res.aggregate}
            >
              {saved?.batchId === result.res.batch_id ? t('research.studies.savedShort') : t('research.studies.save')}
            </Button>
            <Hint>{t('research.studies.saveHint')}</Hint>
          </section>
          <BatchResultView
            title={`${t('research.batch.result')} · D̄ ${fmt(result.res.aggregate?.mean)}`}
            rows={result.res.rows}
            aggregate={result.res.aggregate}
            failed={result.res.failed}
            params={result.res.params}
            maskSrc={(r) => r.mask_png}
            actions={
              <>
                <Button
                  size="xs"
                  variant="ghost"
                  icon={FileSpreadsheet}
                  onClick={() => download(batchApi.batchCsvUrl(result.jobId), 'batch.csv')}
                >
                  CSV
                </Button>
                <Button
                  size="xs"
                  variant="ghost"
                  icon={FileJson}
                  onClick={() => download(batchApi.batchJsonUrl(result.jobId), 'batch.json')}
                >
                  JSON
                </Button>
              </>
            }
          />
        </>
      ) : (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState
            icon={Images}
            title={t('research.batch.emptyTitle')}
            description={t('research.batch.emptyText')}
          />
        </section>
      )}
      <Methodology
        extra={
          <>
            <li>{t('research.method.image')}</li>
            <li>{t('research.batch.methodAudit')}</li>
          </>
        }
      />
    </Workspace>
  );
}
