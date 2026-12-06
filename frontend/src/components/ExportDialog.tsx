/** Export Center: PNG / JPEG / WebP up to the server limit, rendered as a cancellable job. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileJson, Image as ImageIcon, X } from 'lucide-react';
import { api, downloadBlob, downloadUrl, errorText, isAbort, waitForJob } from '../api/client';
import type { Job } from '../api/types';
import { renderRequest, useFF } from '../lib/store';
import { Button, Field, KeyValue, Modal, Note, NumberInput, Progress, Select, Tabs } from './ui';

// Size presets: industry names, not translated.
const PRESETS: { id: string; w: number; h: number }[] = [
  { id: 'HD 1280×720', w: 1280, h: 720 },
  { id: 'Full HD 1920×1080', w: 1920, h: 1080 },
  { id: 'QHD 2560×1440', w: 2560, h: 1440 },
  { id: '4K 3840×2160', w: 3840, h: 2160 },
  { id: '5K 5120×2880', w: 5120, h: 2880 },
  { id: '8K 7680×4320', w: 7680, h: 4320 },
  { id: 'Square 2048', w: 2048, h: 2048 },
  { id: 'Square 4096', w: 4096, h: 4096 },
  { id: 'A4 300 dpi 3508×2480', w: 3508, h: 2480 }
];

type Fmt = 'png' | 'jpeg' | 'webp';

export default function ExportDialog() {
  const { exportOpen, closeExport, params, color, t, settings, setSettings, catalog, notify, downloadProjectFile } =
    useFF();
  const [tab, setTab] = useState<'image' | 'data'>('image');
  const [w, setW] = useState(settings.exportWidth);
  const [h, setH] = useState(settings.exportHeight);
  const [fmt, setFmt] = useState<Fmt>('png');
  const [quality, setQuality] = useState(92);
  const [ss, setSs] = useState(1);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const jobRef = useRef<Job | null>(null);
  jobRef.current = job;

  useEffect(() => {
    if (exportOpen) return;
    // Closing the dialog abandons the export: stop polling and cancel the server job.
    abort.current?.abort();
    const pending = jobRef.current;
    if (pending && (pending.status === 'queued' || pending.status === 'running'))
      void api.cancelJob(pending.id).catch(() => undefined);
    setJob(null);
    setError(null);
  }, [exportOpen]);

  const limit = catalog?.limits.max_export_pixels ?? 8192 * 8192;
  const maxSide = catalog?.limits.max_side ?? 8192;
  const pixels = w * h * ss * ss;
  const tooBig = pixels > limit || w > maxSide || h > maxSide;
  const estMb = useMemo(() => (w * h * (fmt === 'png' ? 1.6 : 0.35)) / 1e6, [w, h, fmt]);
  const running = job !== null && (job.status === 'queued' || job.status === 'running');

  const start = async () => {
    setError(null);
    setSettings({ exportWidth: w, exportHeight: h });
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    try {
      const j = await api.exportImage({ ...renderRequest(params, color, w, h, ss), format: fmt, quality });
      setJob(j);
      const done = await waitForJob(j.id, setJob, ctrl.signal);
      if (done.status === 'completed') {
        await downloadUrl(api.jobFileUrl(done.id), done.file_name || `fractalforge.${fmt}`);
        notify(t('export.done'), 'ok');
      } else if (done.status === 'failed') setError(done.error || t('common.failed'));
    } catch (e) {
      if (!isAbort(e)) setError(errorText(e));
    }
  };

  const cancel = async () => {
    if (job) await api.cancelJob(job.id).catch(() => undefined);
  };

  const downloadParams = () => {
    const payload = { schema: 'fractalforge.params.v1', fractal: params, color };
    downloadBlob(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
      `fractalforge_${params.fractal}_params.json`
    );
  };

  return (
    <Modal
      open={exportOpen}
      onClose={closeExport}
      title={t('export.title')}
      subtitle={t('export.subtitle')}
      width="max-w-xl"
      footer={
        tab === 'image' ? (
          <>
            {running ? (
              <Button variant="danger" icon={X} onClick={() => void cancel()}>
                {t('common.stop')}
              </Button>
            ) : null}
            <Button variant="ghost" onClick={closeExport}>
              {t('common.close')}
            </Button>
            <Button variant="primary" icon={Download} disabled={running || tooBig} onClick={() => void start()}>
              {t('export.render')}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={closeExport}>
            {t('common.close')}
          </Button>
        )
      }
    >
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: 'image', label: t('export.tabImage') },
          { value: 'data', label: t('export.tabData') }
        ]}
      />
      {tab === 'image' ? (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label={t('export.preset')}>
            <Select
              value=""
              onChange={(id) => {
                const p = PRESETS.find((x) => x.id === id);
                if (p) {
                  setW(p.w);
                  setH(p.h);
                }
              }}
              options={[{ value: '', label: '—' }, ...PRESETS.map((p) => ({ value: p.id, label: p.id }))]}
            />
          </Field>
          <Field label={t('export.format')}>
            <Select<Fmt>
              value={fmt}
              onChange={setFmt}
              options={[
                { value: 'png', label: t('export.fmtPng') },
                { value: 'jpeg', label: 'JPEG' },
                { value: 'webp', label: 'WebP' }
              ]}
            />
          </Field>
          <Field label={t('common.width')} hint="px">
            <NumberInput integer min={8} max={maxSide} value={w} onChange={setW} />
          </Field>
          <Field label={t('common.height')} hint="px">
            <NumberInput integer min={8} max={maxSide} value={h} onChange={setH} />
          </Field>
          <Field label={t('export.supersample')} hint={`${ss}×${ss}`}>
            <Select
              value={String(ss)}
              onChange={(v) => setSs(Number(v))}
              options={[
                { value: '1', label: t('export.ssOff') },
                { value: '2', label: '2×2' },
                { value: '3', label: '3×3' }
              ]}
            />
          </Field>
          {fmt !== 'png' ? (
            <Field label={t('common.quality')} hint={String(quality)}>
              <NumberInput integer min={10} max={100} value={quality} onChange={setQuality} />
            </Field>
          ) : (
            <div />
          )}
          <div className="col-span-2">
            <KeyValue
              label={t('export.pixels')}
              value={t('export.megapixels', { n: (pixels / 1e6).toFixed(1), max: (limit / 1e6).toFixed(0) })}
            />
            <KeyValue label={t('export.size')} value={t('export.megabytes', { n: estMb.toFixed(1) })} />
            <KeyValue label={t('common.family')} value={params.fractal} />
          </div>
          {tooBig ? (
            <div className="col-span-2">
              <Note tone="err">{t('export.tooBig')}</Note>
            </div>
          ) : null}
          {job ? (
            <div className="col-span-2 space-y-1">
              <Progress value={job.progress} tone="cyan" />
              <p className="text-[11px] text-ff-mute">
                {t(`job.${job.status}`)} · {(job.progress * 100).toFixed(0)}%
              </p>
            </div>
          ) : null}
          {error ? (
            <div className="col-span-2">
              <Note tone="err">{error}</Note>
            </div>
          ) : null}
          <div className="col-span-2">
            <Note>{t('export.note')}</Note>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <Button icon={FileJson} onClick={downloadParams}>
            {t('export.params')}
          </Button>
          <Button icon={FileJson} onClick={() => void downloadProjectFile()}>
            {t('top.exportProject')}
          </Button>
          <Note>{t('export.dataNote')}</Note>
          {error ? <Note tone="err">{error}</Note> : null}
          <p className="flex items-center gap-1 text-[11px] text-ff-mute">
            <ImageIcon size={12} /> {t('export.csvHint')}
          </p>
        </div>
      )}
    </Modal>
  );
}
