/**
 * 3D Studio: real-time WebGL ray marching of the Mandelbulb and the Menger
 * sponge (same distance estimators as backend/core/mandelbulb.py), with the
 * server CPU sphere tracer as fallback and as an independent reference.
 */
import { AlertTriangle, Box, Cpu, ImageDown, RefreshCw, Sparkles, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { downloadBlob } from '../api/client';
import AxisGizmo from '../components/studio3d/AxisGizmo';
import { clampCamera, type CameraState } from '../components/studio3d/camera';
import ControlsPanel from '../components/studio3d/ControlsPanel';
import CpuViewport from '../components/studio3d/CpuViewport';
import GpuViewport, { type FrameStats, type GpuViewportHandle } from '../components/studio3d/GpuViewport';
import ReferenceModal from '../components/studio3d/ReferenceModal';
import {
  DEFAULT_3D,
  PRESETS_3D,
  defaultCameraFor,
  sanitize3D,
  type Studio3DSettings
} from '../components/studio3d/settings';
import type { CpuFrame } from '../components/studio3d/useCpuRender';
import { Button, Chip, IconButton, Menu, Select } from '../components/ui';
import { useFF } from '../lib/store';

type Failure = { reason: 'unsupported' | 'compile' | 'link' | 'lost'; log: string };
const CPU_WIDTHS = ['320', '480', '640', '960'] as const;

export default function Studio3D() {
  const { t, label, studio3d, setStudio3d, activeStops, color, palettes, setStatus, notify } = useFF();
  const [s, setS] = useState<Studio3DSettings>(() => sanitize3D(studio3d));
  const [failure, setFailure] = useState<Failure | null>(null);
  const [gpuKey, setGpuKey] = useState(0);
  const [stats, setStats] = useState<FrameStats | null>(null);
  const [cpuFrame, setCpuFrame] = useState<CpuFrame | null>(null);
  const [cpuWidth, setCpuWidth] = useState<(typeof CPU_WIDTHS)[number]>('320');
  const [refOpen, setRefOpen] = useState(false);
  const [noticeHidden, setNoticeHidden] = useState(false);
  const [aspect, setAspect] = useState(4 / 3);
  const gpuRef = useRef<GpuViewportHandle | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const cpuMode = failure !== null;

  // ------------------------------------------------------------ persistence (debounced, per project)
  const lastWritten = useRef<string>(JSON.stringify(sanitize3D(studio3d)));
  useEffect(() => {
    const incoming = JSON.stringify(sanitize3D(studio3d));
    if (incoming !== lastWritten.current) {
      lastWritten.current = incoming;
      setS(sanitize3D(studio3d)); // another project was opened / imported
    }
  }, [studio3d]);
  useEffect(() => {
    const json = JSON.stringify(s);
    if (json === lastWritten.current) return undefined;
    const id = setTimeout(() => {
      lastWritten.current = json;
      setStudio3d({ ...s });
    }, 600);
    return () => clearTimeout(id);
  }, [s, setStudio3d]);

  const set = useCallback((patch: Partial<Studio3DSettings>) => setS((prev) => ({ ...prev, ...patch })), []);
  const setCamera = useCallback((c: CameraState) => setS((prev) => ({ ...prev, ...clampCamera(c) })), []);
  const resetCamera = useCallback(() => setS((prev) => ({ ...prev, ...defaultCameraFor(prev.shape) })), []);

  // ------------------------------------------------------------ status bar (throttled)
  const lastStatus = useRef(0);
  const onStats = useCallback(
    (f: FrameStats) => {
      setStats(f);
      const now = performance.now();
      if (!f.interactive || now - lastStatus.current > 300) {
        lastStatus.current = now;
        setStatus({
          render: 'done',
          time: f.ms,
          width: f.width,
          height: f.height,
          engine: f.api === 'webgl2' ? 'WebGL2 ray marching' : 'WebGL1 ray marching'
        });
      }
    },
    [setStatus]
  );
  const onCpuFrame = useCallback(
    (f: CpuFrame) => {
      setCpuFrame(f);
      setStatus({ render: 'done', time: f.ms, width: f.width, height: f.height, engine: 'CPU sphere tracer (server)' });
    },
    [setStatus]
  );

  const onFailure = useCallback(
    (f: Failure) => {
      setFailure(f);
      setNoticeHidden(false);
      setStats(null);
      notify(t(`s3d.fail.${f.reason}`), 'warn');
    },
    [notify, t]
  );

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      if (r.width > 4 && r.height > 4) setAspect(r.width / r.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paletteName = useMemo(() => {
    if (color.stops && color.stops.length >= 2) return t('s3d.color.customStops');
    const p = palettes.find((x) => x.id === color.palette);
    return p ? label(p.name) : color.palette;
  }, [color.stops, color.palette, palettes, label, t]);

  const savePng = async () => {
    const name = `fractalforge_${s.shape}_${s.shape === 'menger' ? `L${s.mengerLevel}` : `p${s.power}`}`;
    if (!cpuMode) {
      const blob = await gpuRef.current?.snapshot();
      if (!blob) {
        notify(t('s3d.saveFailed'), 'err');
        return;
      }
      downloadBlob(blob, `${name}_webgl.png`);
      notify(t('s3d.saved'), 'ok');
    } else if (cpuFrame) {
      downloadBlob(cpuFrame.blob, `${name}_cpu_${cpuFrame.width}x${cpuFrame.height}.png`);
      notify(t('s3d.saved'), 'ok');
    }
  };

  const retryGpu = () => {
    setFailure(null);
    setGpuKey((k) => k + 1);
  };

  const engineLabel = cpuMode ? t('s3d.engine.cpu') : stats ? (stats.api === 'webgl2' ? 'WebGL2' : 'WebGL1') : '…';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-1.5 border-b border-ff-line bg-ff-panel px-2 py-1">
        <Box size={13} className="text-ff-accent" aria-hidden />
        <span className="text-[12px] font-medium text-ff-ink">{t('s3d.title')}</span>
        <Chip tone={cpuMode ? 'warn' : 'cyan'} title={stats?.gpu || undefined}>
          {engineLabel}
        </Chip>
        <Menu
          label={t('s3d.presets')}
          icon={Sparkles}
          items={PRESETS_3D.map((p) => ({ label: t(p.labelKey), onClick: () => set(p.patch) }))}
        />
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {cpuMode ? (
            <>
              <Select
                ariaLabel={t('s3d.cpu.resolution')}
                className="w-[110px]"
                value={cpuWidth}
                onChange={setCpuWidth}
                options={CPU_WIDTHS.map((w) => ({ value: w, label: `${t('s3d.cpu.width')} ${w}` }))}
              />
              <Button size="xs" icon={RefreshCw} onClick={retryGpu} title={t('s3d.retryHint')}>
                {t('s3d.retry')}
              </Button>
            </>
          ) : null}
          <Button size="xs" icon={Cpu} onClick={() => setRefOpen(true)} title={t('s3d.ref.hint')}>
            {t('s3d.ref.button')}
          </Button>
          <Button
            size="xs"
            variant="primary"
            icon={ImageDown}
            onClick={() => void savePng()}
            disabled={cpuMode && !cpuFrame}
            title={cpuMode && !cpuFrame ? t('s3d.ref.noFrame') : t('s3d.saveHint')}
          >
            {t('s3d.save')}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div
          ref={boxRef}
          className="relative min-h-[300px] min-w-0 flex-1 overflow-hidden"
          style={{ background: s.background }}
        >
          {cpuMode ? (
            <CpuViewport
              settings={s}
              paletteId={color.palette}
              stops={activeStops}
              cpuWidth={Number(cpuWidth)}
              ariaLabel={t('s3d.aria')}
              t={t}
              onCamera={setCamera}
              onReset={resetCamera}
              onFrame={onCpuFrame}
            />
          ) : (
            <GpuViewport
              key={gpuKey}
              ref={gpuRef}
              settings={s}
              stops={activeStops}
              ariaLabel={t('s3d.aria')}
              onCamera={setCamera}
              onReset={resetCamera}
              onStats={onStats}
              onFailure={onFailure}
            />
          )}

          {failure && !noticeHidden ? (
            <div
              role="alert"
              className="absolute left-2 right-2 top-2 max-w-[560px] border border-ff-warn/45 bg-ff-bg/90 px-2.5 py-2 text-[11px] leading-relaxed text-ff-warn"
            >
              <div className="flex items-start gap-1.5">
                <AlertTriangle size={13} className="mt-[1px] shrink-0" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{t(`s3d.fail.${failure.reason}`)}</p>
                  <p className="text-ff-dim">{t('s3d.fail.fallback')}</p>
                  {failure.log ? (
                    <details className="mt-1 text-ff-mute">
                      <summary className="cursor-pointer select-none">{t('s3d.fail.log')}</summary>
                      <pre className="ff-scroll mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[10px]">
                        {failure.log}
                      </pre>
                    </details>
                  ) : null}
                </div>
                <IconButton
                  icon={X}
                  label={t('s3d.fail.hide')}
                  onClick={() => setNoticeHidden(true)}
                  className="-mr-1 -mt-1 shrink-0"
                />
              </div>
            </div>
          ) : null}
          {failure && noticeHidden ? (
            <button
              type="button"
              onClick={() => setNoticeHidden(false)}
              title={t(`s3d.fail.${failure.reason}`)}
              aria-label={t(`s3d.fail.${failure.reason}`)}
              className="absolute left-2 top-2 flex h-6 w-6 items-center justify-center border border-ff-warn/45 bg-ff-bg/90 text-ff-warn"
            >
              <AlertTriangle size={12} />
            </button>
          ) : null}

          <div className="pointer-events-none absolute bottom-2 left-2 flex items-end gap-2">
            <AxisGizmo camera={s} />
            <div className="border border-ff-line/70 bg-ff-bg/80 px-2 py-1 font-mono text-[9.5px] leading-relaxed text-ff-mute">
              {s.shape === 'mandelbulb' ? (
                <div>
                  n = {s.power.toFixed(1)} · iter {s.iterations}
                </div>
              ) : (
                <div>Menger L{s.mengerLevel}</div>
              )}
              {cpuMode ? (
                cpuFrame ? (
                  <div>
                    {cpuFrame.width}×{cpuFrame.height} · {Math.round(cpuFrame.ms)} ms · CPU
                  </div>
                ) : (
                  <div>CPU …</div>
                )
              ) : stats ? (
                <>
                  <div>
                    {stats.width}×{stats.height} · {Math.round(stats.scale * 100)}%
                    {stats.interactive ? <span className="text-ff-warn"> · {t('s3d.interactive')}</span> : null}
                  </div>
                  <div>
                    {t('s3d.frameTime')} {stats.ms < 10 ? stats.ms.toFixed(1) : Math.round(stats.ms)} ms · {s.maxSteps}{' '}
                    {t('s3d.stepsShort')}
                  </div>
                </>
              ) : null}
            </div>
          </div>
          <div className="pointer-events-none absolute bottom-2 right-2 hidden max-w-[46%] text-right text-[10px] text-ff-mute sm:block">
            {t('s3d.controlsHint')}
          </div>
        </div>

        <aside className="ff-scroll max-h-[46vh] shrink-0 overflow-y-auto border-t border-ff-line bg-ff-panel lg:max-h-none lg:w-[300px] lg:border-l lg:border-t-0">
          <ControlsPanel
            s={s}
            set={set}
            stops={activeStops}
            paletteName={paletteName}
            t={t}
            cpuMode={cpuMode}
            onResetCamera={resetCamera}
            onResetAll={() => setS({ ...DEFAULT_3D })}
          />
        </aside>
      </div>

      <ReferenceModal
        open={refOpen}
        onClose={() => setRefOpen(false)}
        settings={s}
        paletteId={color.palette}
        stops={activeStops}
        aspect={aspect}
        gpuSnapshot={cpuMode ? null : () => gpuRef.current?.snapshot() ?? Promise.resolve(null)}
        t={t}
      />
    </div>
  );
}
