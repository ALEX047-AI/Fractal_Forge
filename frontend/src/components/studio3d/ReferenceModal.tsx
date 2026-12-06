/**
 * "Reference CPU render": the current scene rendered by the server's NumPy
 * sphere tracer next to a snapshot of the WebGL view — same DE formulas,
 * same camera convention, two independent engines.
 */
import { Cpu, Download, MonitorPlay, RefreshCw, Square } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { downloadBlob } from '../../api/client';
import type { Stop } from '../../api/types';
import { Button, KeyValue, Modal, Note, Select } from '../ui';
import type { Studio3DSettings } from './settings';
import { buildCpuRequest, fitCpuSize } from './uniforms';
import { useCpuRender } from './useCpuRender';

interface Props {
  open: boolean;
  onClose: () => void;
  settings: Studio3DSettings;
  paletteId: string;
  stops: Stop[];
  aspect: number;
  gpuSnapshot: (() => Promise<Blob | null>) | null;
  t: (k: string, v?: Record<string, string | number>) => string;
}

const WIDTHS = ['320', '480', '640', '960', '1280'] as const;

export default function ReferenceModal({ open, onClose, settings, paletteId, stops, aspect, gpuSnapshot, t }: Props) {
  const [width, setWidth] = useState<(typeof WIDTHS)[number]>('480');
  const [gpuUrl, setGpuUrl] = useState<string | null>(null);
  const gpuUrlRef = useRef<string | null>(null);
  const { frame, busy, error, render, cancel } = useCpuRender();
  const size = fitCpuSize(aspect, Number(width));

  const run = useCallback(async () => {
    if (gpuSnapshot) {
      const blob = await gpuSnapshot();
      if (blob) {
        if (gpuUrlRef.current) URL.revokeObjectURL(gpuUrlRef.current);
        gpuUrlRef.current = URL.createObjectURL(blob);
        setGpuUrl(gpuUrlRef.current);
      }
    }
    await render(buildCpuRequest(settings, paletteId, stops, size.width, size.height));
  }, [gpuSnapshot, render, settings, paletteId, stops, size.width, size.height]);

  // render once when the dialog opens
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    if (open) void runRef.current();
    else cancel();
  }, [open, cancel]);

  useEffect(
    () => () => {
      if (gpuUrlRef.current) URL.revokeObjectURL(gpuUrlRef.current);
    },
    []
  );

  const pixels = size.width * size.height;

  return (
    <Modal
      open={open}
      onClose={onClose}
      width="max-w-5xl"
      title={t('s3d.ref.title')}
      subtitle={t('s3d.ref.subtitle')}
      footer={
        <>
          <div className="mr-auto flex items-center gap-2">
            <span className="text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{t('s3d.ref.width')}</span>
            <Select
              ariaLabel={t('s3d.ref.width')}
              className="w-[150px]"
              value={width}
              onChange={setWidth}
              options={WIDTHS.map((w) => ({
                value: w,
                label: `${fitCpuSize(aspect, Number(w)).width}×${fitCpuSize(aspect, Number(w)).height}`
              }))}
            />
          </div>
          {busy ? (
            <Button icon={Square} variant="danger" onClick={cancel}>
              {t('common.stop')}
            </Button>
          ) : (
            <Button icon={RefreshCw} onClick={() => void run()}>
              {t('s3d.ref.rerender')}
            </Button>
          )}
          <Button
            icon={Download}
            disabled={!frame}
            title={frame ? undefined : t('s3d.ref.noFrame')}
            onClick={() =>
              frame && downloadBlob(frame.blob, `fractalforge_${settings.shape}_cpu_${frame.width}x${frame.height}.png`)
            }
          >
            {t('s3d.ref.download')}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {t('common.close')}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        <figure className="min-w-0">
          <figcaption className="mb-1 flex items-center gap-1.5 text-[11px] text-ff-dim">
            <MonitorPlay size={12} /> {t('s3d.ref.gpu')}
          </figcaption>
          <div
            className="relative flex items-center justify-center border border-ff-line"
            style={{ aspectRatio: `${size.width} / ${size.height}`, background: settings.background }}
          >
            {gpuSnapshot && gpuUrl ? (
              <img src={gpuUrl} alt={t('s3d.ref.gpu')} className="h-full w-full object-contain" />
            ) : (
              <span className="px-4 text-center text-[11px] text-ff-mute">{t('s3d.ref.noGpu')}</span>
            )}
          </div>
        </figure>
        <figure className="min-w-0">
          <figcaption className="mb-1 flex items-center gap-1.5 text-[11px] text-ff-dim">
            <Cpu size={12} /> {t('s3d.ref.cpu')}
          </figcaption>
          <div
            className="relative flex items-center justify-center border border-ff-line"
            style={{ aspectRatio: `${size.width} / ${size.height}`, background: settings.background }}
          >
            {frame ? (
              <img
                src={frame.url}
                alt={t('s3d.ref.cpu')}
                className="h-full w-full object-contain"
                style={{ imageRendering: 'auto' }}
              />
            ) : null}
            {busy ? (
              <div className="ff-pulse absolute inset-x-0 bottom-0 bg-ff-bg/80 px-2 py-1 text-center text-[11px] text-ff-dim">
                {t('s3d.cpu.rendering', { w: size.width, h: size.height })}
              </div>
            ) : null}
          </div>
        </figure>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <div>
          <KeyValue label={t('s3d.ref.pixels')} value={pixels.toLocaleString()} />
          <KeyValue label={t('s3d.ref.time')} value={frame ? `${Math.round(frame.ms)} ms` : '—'} />
          <KeyValue
            label={t('s3d.ref.camera')}
            value={`${settings.yaw.toFixed(1)}° / ${settings.pitch.toFixed(1)}° / ${settings.distance.toFixed(2)} / ${settings.fov.toFixed(0)}°`}
          />
          <KeyValue label={t('s3d.ref.steps')} value={settings.maxSteps} />
        </div>
        <div className="space-y-2">
          {error ? (
            <Note tone="err">
              {t('s3d.cpu.error')}: {error}
            </Note>
          ) : null}
          <Note>{t('s3d.ref.diff')}</Note>
        </div>
      </div>
    </Modal>
  );
}
