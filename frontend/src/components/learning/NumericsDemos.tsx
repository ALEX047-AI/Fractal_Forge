import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { RenderStats } from '../../api/types';
import FractalCanvas from '../FractalCanvas';
import { Button, Chip, IconButton, KeyValue, Note, Slider } from '../ui';
import { sanitizeColor } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { formatZoom, precisionOk } from '../../lib/view';
import { demoParams, invLogScale, logScale, precisionRatio, sci, superscript } from './math';
import { DemoPanel, Segmented } from './shared';
import { useOpenInStudio } from './hooks';

const TRUE_AREA = 1.5066; // Mandelbrot set area, numerical estimates ≈ 1.50659 (Förstemann et al.)
const IT_LO = 4;
const IT_HI = 2000;

export function IterationsDemo() {
  const { t } = useFF();
  const openInStudio = useOpenInStudio();
  const [maxIter, setMaxIter] = useState(12);
  const [stats, setStats] = useState<RenderStats | null>(null);
  const [log, setLog] = useState<{ it: number; inside: number; area: number }[]>([]);
  const params = demoParams({ fractal: 'mandelbrot', center_x: -0.6, center_y: 0, span: 3.4, max_iter: maxIter });
  const color = sanitizeColor({ palette: 'cosmic' });
  const shown = stats?.width ? stats : null;
  const area = shown ? shown.inside_fraction * params.span * params.span * (shown.height / shown.width) : null;

  const onStats = (s: RenderStats | null) => {
    setStats(s);
    if (!s?.width) return;
    const a = s.inside_fraction * params.span * params.span * (s.height / s.width);
    setLog((prev) =>
      [
        { it: params.max_iter, inside: s.inside_fraction, area: a },
        ...prev.filter((r) => r.it !== params.max_iter)
      ].slice(0, 8)
    );
  };

  return (
    <DemoPanel title={t('learn.iter.title')} onOpen={() => openInStudio(params, color)}>
      <div className="grid gap-2.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] w-full overflow-hidden border border-ff-line">
          <FractalCanvas params={params} color={color} interactive={false} maxPixels={500_000} onStats={onStats} />
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div>
            <div className="mb-1 flex items-center justify-between text-[10.5px] text-ff-mute">
              <span>max_iter</span>
              <span className="font-mono text-[12px] text-ff-ink">{maxIter}</span>
            </div>
            <Slider
              label="max_iter"
              value={invLogScale(maxIter, IT_LO, IT_HI)}
              min={0}
              max={1}
              step={0.005}
              onChange={(v) => setMaxIter(logScale(v, IT_LO, IT_HI))}
            />
            <div className="mt-1 flex flex-wrap gap-1">
              {[4, 8, 16, 50, 250, 2000].map((n) => (
                <Button key={n} size="xs" variant={n === maxIter ? 'cyan' : 'subtle'} onClick={() => setMaxIter(n)}>
                  {n}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <KeyValue
              label={t('learn.iter.inside')}
              value={shown ? `${(shown.inside_fraction * 100).toFixed(2)} %` : '…'}
            />
            <KeyValue label={t('learn.iter.area')} value={area !== null ? area.toFixed(4) : '…'} />
            <KeyValue label={t('learn.iter.trueArea')} value={`≈ ${TRUE_AREA}`} />
          </div>
          {log.length > 1 ? (
            <div className="border border-ff-line">
              <div className="flex items-center justify-between border-b border-ff-line px-2 py-0.5">
                <span className="text-[10px] uppercase tracking-[0.06em] text-ff-mute">{t('learn.iter.history')}</span>
                <IconButton
                  icon={Trash2}
                  label={t('common.reset')}
                  onClick={() => setLog([])}
                  className="h-5 w-5"
                  size={11}
                />
              </div>
              <table className="ff-table">
                <thead>
                  <tr>
                    <th className="num">max_iter</th>
                    <th className="num">{t('learn.iter.insideShort')}</th>
                    <th className="num">{t('learn.iter.areaShort')}</th>
                  </tr>
                </thead>
                <tbody>
                  {[...log]
                    .sort((a, b) => a.it - b.it)
                    .map((r) => (
                      <tr key={r.it}>
                        <td className="num font-mono">{r.it}</td>
                        <td className="num font-mono">{(r.inside * 100).toFixed(2)} %</td>
                        <td className="num font-mono">{r.area.toFixed(4)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <p className="text-[10.5px] leading-relaxed text-ff-mute">{t('learn.iter.note')}</p>
        </div>
      </div>
    </DemoPanel>
  );
}

const DEEP = { x: -0.743643887037151, y: 0.13182590420533 };
const LEVELS = [1e4, 1e8, 1e12, 1e13, 1e14, 1e15];

export function PrecisionDemo() {
  const { t, catalog } = useFF();
  const openInStudio = useOpenInStudio();
  const [zoom, setZoom] = useState(1e12);
  const [canvasW, setCanvasW] = useState(640);
  const limit = catalog?.limits.max_iter ?? 20000;
  const params = demoParams({
    fractal: 'mandelbrot',
    center_x: DEEP.x,
    center_y: DEEP.y,
    span: 3.4 / zoom,
    max_iter: Math.min(limit, Math.round(400 + 400 * Math.log10(zoom)))
  });
  const color = sanitizeColor({ palette: 'inferno' });
  const ok = precisionOk(params, canvasW);
  const ratio = precisionRatio(params, canvasW);

  return (
    <DemoPanel title={t('learn.prec.title')} onOpen={() => openInStudio(params, color)}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmented<number>
          ariaLabel={t('learn.prec.zoom')}
          value={zoom}
          onChange={setZoom}
          options={LEVELS.map((z) => ({ value: z, label: `10${superscript(Math.round(Math.log10(z)))}×` }))}
        />
        <Chip tone={ok ? 'ok' : 'warn'}>{ok ? t('learn.prec.ok') : t('learn.prec.limit')}</Chip>
      </div>
      <div className="grid gap-2.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] w-full overflow-hidden border border-ff-line">
          <FractalCanvas
            params={params}
            color={color}
            interactive={false}
            maxPixels={400_000}
            onStats={(s) => {
              if (s?.width) setCanvasW(s.width);
            }}
          />
        </div>
        <div className="min-w-0">
          <KeyValue label={t('learn.prec.zoom')} value={formatZoom(params.span)} />
          <KeyValue label="span" value={sci(params.span, 3)} />
          <KeyValue label={t('learn.prec.pixel')} value={sci(params.span / canvasW, 3)} />
          <KeyValue
            label="ε·|c|"
            value={sci(2.220446049250313e-16 * Math.max(1, Math.abs(DEEP.x), Math.abs(DEEP.y)), 3)}
          />
          <KeyValue label={t('learn.prec.ratio')} value={sci(ratio, 3)} />
          <KeyValue label="max_iter" value={params.max_iter} />
          <div className="mt-2">
            <Note tone={ok ? 'info' : 'warn'}>{ok ? t('learn.prec.okNote') : t('learn.prec.limitNote')}</Note>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-ff-mute">{t('learn.prec.note')}</p>
        </div>
      </div>
    </DemoPanel>
  );
}
