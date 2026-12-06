/** Settings panel: 2D compute mode (auto / CPU / GPU) and the GPU-vs-server check. */
import { errorText } from '../../api/client';
import { useMemo, useState } from 'react';
import { Cpu, Play } from 'lucide-react';
import type { FractalId, FractalParams } from '../../api/types';
import { DEFAULT_COLOR, DEFAULT_PARAMS, paramsForFamily } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { Button, Chip, KeyValue, Note, Panel } from '../ui';
import { cn } from '../../lib/cn';
import { COMPUTE_MODES } from './engine';
import { probeWebGL } from './renderer2d';
import { checkView, type GpuCheckResult } from './validate';

interface Case {
  label: string;
  fractal: FractalId;
  patch?: Partial<FractalParams>;
}

const CHECK_CASES: Case[] = [
  { label: 'Mandelbrot · 250', fractal: 'mandelbrot', patch: { max_iter: 250 } },
  { label: 'Mandelbrot · 1000', fractal: 'mandelbrot', patch: { max_iter: 1000 } },
  {
    label: 'Mandelbrot seahorse · 1000',
    fractal: 'mandelbrot',
    patch: { max_iter: 1000, center_x: -0.745, center_y: 0.11, span: 0.01 }
  },
  { label: 'Julia · 250', fractal: 'julia', patch: { max_iter: 250 } },
  { label: 'Julia · 1000', fractal: 'julia', patch: { max_iter: 1000 } },
  { label: 'Burning Ship · 250', fractal: 'burningship', patch: { max_iter: 250 } },
  { label: 'Multibrot p=3 · 250', fractal: 'multibrot', patch: { max_iter: 250 } },
  { label: 'Multibrot p=2.5 · 250', fractal: 'multibrot', patch: { max_iter: 250, power: 2.5 } },
  { label: 'Multi-Julia · 250', fractal: 'multijulia', patch: { max_iter: 250 } },
  { label: 'Tricorn · 250', fractal: 'tricorn', patch: { max_iter: 250 } },
  { label: 'Phoenix · 250', fractal: 'phoenix', patch: { max_iter: 250 } }
];

const pct = (x: number) => `${(x * 100).toFixed(2)} %`;

export default function GpuSettingsPanel() {
  const { t, settings, setSettings, spec, catalog } = useFF();
  const api = useMemo(() => probeWebGL(), []);
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState<GpuCheckResult[]>([]);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    setRunning(true);
    setErr(null);
    setRows([]);
    try {
      for (const cs of CHECK_CASES) {
        const s = spec(cs.fractal);
        const base = s ? paramsForFamily(s, DEFAULT_PARAMS) : { ...DEFAULT_PARAMS, fractal: cs.fractal };
        const res = await checkView(cs.label, { ...base, ...cs.patch }, DEFAULT_COLOR);
        setRows((prev) => [...prev, res]);
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setRunning(false);
    }
  };

  return (
    <Panel title={t('gpu.mode')} className="lg:col-span-2">
      <div className="mb-1.5 flex flex-wrap items-center gap-2">
        <div
          className="inline-flex overflow-hidden rounded-[3px] border border-ff-line"
          role="radiogroup"
          aria-label={t('gpu.mode')}
        >
          {COMPUTE_MODES.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={settings.computeMode === m}
              onClick={() => setSettings({ computeMode: m })}
              className={cn(
                'h-6 px-2.5 text-[11px]',
                settings.computeMode === m ? 'bg-ff-accent/20 text-ff-ink' : 'bg-ff-bg text-ff-dim hover:bg-ff-raise'
              )}
            >
              {t(`gpu.mode.${m}`)}
            </button>
          ))}
        </div>
        <Chip tone={api ? 'ok' : 'warn'}>
          {t('gpu.available')}: {api ? (api === 'webgl2' ? 'WebGL2' : 'WebGL1') : t('gpu.none')}
        </Chip>
      </div>
      <p className="mb-2 text-[10.5px] leading-snug text-ff-mute">{t('gpu.modeHint')}</p>

      <div className="mt-2 border-t border-ff-line/60 pt-2">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11.5px] text-ff-ink">
            <Cpu size={12} className="text-ff-cyan" />
            {t('gpu.check.title')}
          </div>
          <div className="flex items-center gap-1.5">
            {rows.length ? (
              <Button
                size="xs"
                variant="subtle"
                onClick={() => void navigator.clipboard.writeText(JSON.stringify(rows, null, 1)).catch(() => undefined)}
              >
                {t('gpu.check.copy')}
              </Button>
            ) : null}
            <Button
              size="xs"
              variant="cyan"
              icon={Play}
              disabled={!api || running || !catalog}
              onClick={() => void run()}
            >
              {running ? t('gpu.check.running') : t('gpu.check.run')}
            </Button>
          </div>
        </div>
        <p className="mb-1.5 text-[10.5px] leading-snug text-ff-mute">{t('gpu.check.hint')}</p>
        {!api ? <Note tone="warn">{t('gpu.check.noWebgl')}</Note> : null}
        {err ? <Note tone="err">{err}</Note> : null}
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[10.5px]" data-testid="gpu-check">
              <thead className="text-ff-mute">
                <tr>
                  <th className="py-0.5 pr-2 text-left font-normal">{t('gpu.check.view')}</th>
                  <th className="px-1 text-right font-normal">{t('gpu.check.class')}</th>
                  <th className="px-1 text-right font-normal">{t('gpu.check.inside')}</th>
                  <th className="px-1 text-right font-normal">{t('gpu.check.rgbExact')}</th>
                  <th className="px-1 text-right font-normal">{t('gpu.check.rgbNear')}</th>
                  <th className="px-1 text-right font-normal">{t('gpu.check.gpuMs')}</th>
                  <th className="pl-1 text-right font-normal">{t('gpu.check.cpuMs')}</th>
                </tr>
              </thead>
              <tbody className="font-mono text-ff-dim">
                {rows.map((r) => (
                  <tr key={r.label} className="border-t border-ff-line/40">
                    <td className="py-0.5 pr-2 font-sans text-ff-ink">{r.label}</td>
                    <td className="px-1 text-right">{pct(r.classAgreement)}</td>
                    <td className="px-1 text-right">{pct(r.insideAgreement)}</td>
                    <td className="px-1 text-right">{pct(r.rgbExact)}</td>
                    <td className="px-1 text-right">{pct(r.rgbNear)}</td>
                    <td className="px-1 text-right">{r.gpuMs.toFixed(1)}</td>
                    <td className="pl-1 text-right">
                      {r.serverComputeMs.toFixed(0)} / {r.serverRequestMs.toFixed(0)}
                      {r.serverCached ? ' (cache)' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-1">
              <KeyValue
                label="GPU"
                value={`${rows[0].api} · ${rows[0].gpu || '—'} · ${rows[0].width}×${rows[0].height}`}
              />
            </div>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}
