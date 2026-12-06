/** Animation export: background job on the server (ZIP of PNG frames, GIF or MP4). */
import { Download, Film, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, downloadBlob, isAbort, waitForJob } from '../../api/client';
import type { Job, Keyframe } from '../../api/types';
import { Button, Chip, KeyValue, Note, Progress, SectionTitle, Select } from '../ui';
import { duplicateTimes, frameCount } from './timelineMath';

type T = (k: string, v?: Record<string, string | number>) => string;
type Format = 'zip' | 'gif' | 'mp4';

export const EXPORT_PRESETS = [
  { id: '320x240', w: 320, h: 240 },
  { id: '640x360', w: 640, h: 360 },
  { id: '640x480', w: 640, h: 480 },
  { id: '854x480', w: 854, h: 480 },
  { id: '1280x720', w: 1280, h: 720 },
  { id: '1920x1080', w: 1920, h: 1080 }
] as const;

interface JobResult { file: string; bytes: number; frames: number }

/** Export job state lives in the page so switching inspector tabs does not lose it. */
export function useExportJob(t: T, notify: (s: string, tone?: 'info' | 'ok' | 'warn' | 'err') => void) {
  const [job, setJob] = useState<Job<JobResult> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const pollCtrl = useRef<AbortController | null>(null);

  useEffect(() => () => pollCtrl.current?.abort(), []);

  const start = useCallback(async (body: Record<string, unknown>) => {
    setError(null);
    setStarting(true);
    pollCtrl.current?.abort();
    try {
      const j = await api.animationJob(body);
      setJob(j as Job<JobResult>);
      const ctrl = new AbortController();
      pollCtrl.current = ctrl;
      const final = await waitForJob<JobResult>(j.id, (u) => setJob(u), ctrl.signal, 500);
      if (final.status === 'completed') notify(t('anim.exp.done'), 'ok');
      else if (final.status === 'failed') setError(final.error || t('common.failed'));
    } catch (e) {
      if (!isAbort(e)) setError(String((e as Error)?.message || e));
    } finally {
      setStarting(false);
    }
  }, [notify, t]);

  const stop = useCallback(async () => {
    if (!job) return;
    try {
      const j = await api.cancelJob(job.id);
      setJob((prev) => (prev ? { ...prev, ...j } as Job<JobResult> : prev));
    } catch (e) {
      setError(String((e as Error)?.message || e));
    }
  }, [job]);

  return { job, error, starting, start, stop };
}

interface Props {
  t: T;
  keyframes: Keyframe[];
  duration: number;
  fps: number;
  formats: string[];
  maxFrames: number;
  exportJob: ReturnType<typeof useExportJob>;
}

export default function ExportPanel({ t, keyframes, duration, fps, formats, maxFrames, exportJob }: Props) {
  const [format, setFormat] = useState<Format>('zip');
  const [preset, setPreset] = useState<string>('640x360');
  const [ss, setSs] = useState<'1' | '2'>('1');
  const { job, error, starting, start, stop } = exportJob;

  const available = (['zip', 'gif', 'mp4'] as Format[]).filter((f) => formats.includes(f));
  useEffect(() => {
    if (available.length && !available.includes(format)) setFormat(available[0]);
  }, [available, format]);

  const size = EXPORT_PRESETS.find((p) => p.id === preset) || EXPORT_PRESETS[1];
  const frames = frameCount(duration, fps);
  const dups = duplicateTimes(keyframes);
  const active = !!job && (job.status === 'queued' || job.status === 'running');
  const problems: string[] = [];
  if (!keyframes.length) problems.push(t('anim.exp.noKeys'));
  if (frames > maxFrames) problems.push(t('anim.tooManyFrames', { max: maxFrames }));
  if (dups.length) problems.push(t('anim.exp.dupTimes'));
  const gifHeavy = format === 'gif' && frames * size.w * size.h > 120 * 640 * 360;

  const formatLabel: Record<Format, string> = { zip: t('anim.exp.zip'), gif: 'GIF', mp4: 'MP4 (H.264)' };
  const tone = job?.status === 'completed' ? 'ok' : job?.status === 'failed' ? 'err' : job?.status === 'cancelled' ? 'warn' : 'cyan';

  return (
    <div className="space-y-2.5 px-2.5 py-2.5">
      <SectionTitle>{t('anim.exp.title')}</SectionTitle>
      <label className="block">
        <span className="mb-1 block text-[10.5px] text-ff-mute">{t('anim.exp.format')}</span>
        <Select ariaLabel={t('anim.exp.format')} value={format} onChange={setFormat} options={available.map((f) => ({ value: f, label: formatLabel[f] }))} disabled={active} />
      </label>
      {!formats.includes('mp4') ? <p className="text-[10px] text-ff-mute">{t('anim.exp.noMp4')}</p> : null}
      <label className="block">
        <span className="mb-1 block text-[10.5px] text-ff-mute">{t('anim.exp.resolution')}</span>
        <Select ariaLabel={t('anim.exp.resolution')} value={preset} onChange={setPreset} disabled={active}
          options={EXPORT_PRESETS.map((p) => ({ value: p.id, label: `${p.w}×${p.h}` }))} />
      </label>
      <label className="block">
        <span className="mb-1 block text-[10.5px] text-ff-mute">{t('anim.exp.supersample')}</span>
        <Select ariaLabel={t('anim.exp.supersample')} value={ss} onChange={setSs} disabled={active}
          options={[{ value: '1', label: '1× (' + t('anim.exp.ssOff') + ')' }, { value: '2', label: '2×2 (' + t('anim.exp.ssOn') + ')' }]} />
      </label>
      <div>
        <KeyValue label={t('anim.exp.frames')} value={`${frames}${frames > maxFrames ? ` > ${maxFrames}` : ''}`} />
        <KeyValue label={t('anim.exp.length')} value={`${duration} s · ${fps} fps`} />
        <KeyValue label={t('anim.exp.pixels')} value={`${((frames * size.w * size.h * Number(ss) ** 2) / 1e6).toFixed(1)} M`} />
      </div>
      {gifHeavy ? <Note tone="warn">{t('anim.exp.gifHeavy')}</Note> : null}
      {problems.map((p) => <Note key={p} tone="err">{p}</Note>)}

      {active ? (
        <Button variant="danger" icon={Square} className="w-full" onClick={() => void stop()}>{t('common.stop')}</Button>
      ) : (
        <Button
          variant="primary"
          icon={Film}
          className="w-full"
          disabled={problems.length > 0 || starting}
          title={problems[0]}
          onClick={() => void start({ keyframes, duration, fps, width: size.w, height: size.h, supersample: Number(ss), format })}
        >
          {t('anim.exp.start')}
        </Button>
      )}

      {job ? (
        <div className="space-y-1.5 border border-ff-line bg-ff-bg/50 p-2">
          <div className="flex items-center justify-between gap-2">
            <Chip tone={tone}>{t(`job.${job.status}`)}</Chip>
            <span className="font-mono text-[10px] text-ff-mute">{Math.round(job.progress * 100)}%</span>
          </div>
          <Progress value={job.progress} tone={job.status === 'completed' ? 'ok' : 'cyan'} />
          {job.message ? <p className="truncate text-[10px] text-ff-mute" title={job.message}>{job.message}</p> : null}
          {job.status === 'completed' && job.has_file ? (
            <Button
              size="xs"
              icon={Download}
              className="w-full"
              onClick={() => downloadBlob(api.jobFileUrl(job.id), job.file_name || `fractalforge_animation.${format}`)}
            >
              {t('common.download')} {job.file_name ? `· ${job.file_name}` : ''}
              {job.result?.bytes ? ` · ${(job.result.bytes / 1048576).toFixed(1)} MB` : ''}
            </Button>
          ) : null}
        </div>
      ) : null}
      {error ? <Note tone="err">{error}</Note> : null}
      <p className="text-[10px] leading-relaxed text-ff-mute">{t('anim.exp.note')}</p>
    </div>
  );
}
