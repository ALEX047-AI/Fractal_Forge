import { useCallback, useEffect, useRef, useState } from 'react';
import { MousePointerClick, RotateCcw } from 'lucide-react';
import { api, isAbort, errorText } from '../../api/client';
import type { ColorParams } from '../../api/types';
import FractalCanvas from '../FractalCanvas';
import { Button, Chip, Note } from '../ui';
import { sanitizeColor } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { formatComplex, formatZoom, planeToScreen, type ViewLike } from '../../lib/view';
import { demoParams, orbitPath } from './math';
import { DemoPanel } from './shared';
import { useElementSize, useOpenInStudio } from './hooks';

interface OrbitResult {
  x: number;
  y: number;
  orbit: [number, number][];
  escaped_at: number | null;
  bounded: boolean;
  steps: number;
}

const BASE = demoParams({
  fractal: 'mandelbrot',
  center_x: -0.6,
  center_y: 0,
  span: 3.4,
  max_iter: 300,
  escape_radius: 4
});
const COLOR: ColorParams = sanitizeColor({ palette: 'deepspace' });
const SAMPLES: { label: string; x: number; y: number }[] = [
  { label: 'c = −1', x: -1, y: 0 },
  { label: 'c = 0.25', x: 0.25, y: 0 },
  { label: 'c = i', x: 0, y: 1 },
  { label: 'c = −0.12 + 0.75i', x: -0.12, y: 0.75 },
  { label: 'c = 0.3 + 0.5i', x: 0.3, y: 0.5 },
  { label: 'c = −1.3 + 0.3i', x: -1.3, y: 0.3 }
];
const STEPS = 200;

export default function OrbitDemo() {
  const { t } = useFF();
  const openInStudio = useOpenInStudio();
  const [view, setView] = useState<ViewLike>({ center_x: BASE.center_x, center_y: BASE.center_y, span: BASE.span });
  const [result, setResult] = useState<OrbitResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const overlay = useElementSize<HTMLDivElement>();
  const params = { ...BASE, ...view };

  const pick = useCallback(async (x: number, y: number) => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    setError(null);
    try {
      const r = await api.orbit(BASE, x, y, STEPS, c.signal);
      setResult({ x, y, orbit: r.orbit, escaped_at: r.escaped_at, bounded: r.bounded, steps: STEPS });
    } catch (e) {
      if (!isAbort(e)) setError(errorText(e));
    } finally {
      if (ctrl.current === c) setLoading(false);
    }
  }, []);
  useEffect(() => () => ctrl.current?.abort(), []);

  const { w, h } = overlay;
  const marker = result && w ? planeToScreen(view, result.x, result.y, w, h) : null;
  const origin = w ? planeToScreen(view, 0, 0, w, h) : null;
  const radiusPx = w ? (2 / view.span) * w : 0;

  return (
    <DemoPanel
      title={t('learn.orbit.title')}
      onOpen={() => openInStudio(params, COLOR)}
      actions={
        <Button
          size="xs"
          variant="ghost"
          icon={RotateCcw}
          onClick={() => {
            setView({ center_x: BASE.center_x, center_y: BASE.center_y, span: BASE.span });
            setResult(null);
          }}
        >
          {t('common.reset')}
        </Button>
      }
    >
      <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] w-full overflow-hidden border border-ff-line">
          <FractalCanvas
            params={params}
            color={COLOR}
            onView={(v) => setView({ center_x: v.center_x, center_y: v.center_y, span: v.span })}
            onPick={(pt) => void pick(pt.x, pt.y)}
            maxPixels={700_000}
          >
            <div ref={overlay.ref} className="pointer-events-none absolute inset-0">
              {w ? (
                <svg width={w} height={h} className="absolute inset-0" aria-hidden>
                  {origin ? (
                    <circle
                      cx={origin.px}
                      cy={origin.py}
                      r={radiusPx}
                      fill="none"
                      stroke="rgba(255,255,255,0.28)"
                      strokeDasharray="3 4"
                    />
                  ) : null}
                  {result ? (
                    <>
                      <path
                        d={orbitPath(result.orbit, view, w, h)}
                        fill="none"
                        stroke="rgb(var(--ff-cyan))"
                        strokeWidth={1.3}
                        strokeLinejoin="round"
                        opacity={0.95}
                      />
                      {result.orbit.slice(0, 60).map(([x, y], i) => {
                        const s = planeToScreen(view, x, y, w, h);
                        return Math.abs(s.px) < 4 * w && Math.abs(s.py) < 4 * h ? (
                          <circle
                            key={i}
                            cx={s.px}
                            cy={s.py}
                            r={i === 0 ? 3 : 2}
                            fill={i === 0 ? '#ffffff' : 'rgb(var(--ff-cyan))'}
                          />
                        ) : null;
                      })}
                    </>
                  ) : null}
                  {marker ? (
                    <circle
                      cx={marker.px}
                      cy={marker.py}
                      r={5}
                      fill="none"
                      stroke="rgb(var(--ff-accent))"
                      strokeWidth={2}
                    />
                  ) : null}
                </svg>
              ) : null}
            </div>
          </FractalCanvas>
          <div className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-[3px] bg-ff-panel/85 px-1.5 py-0.5 font-mono text-[10px] text-ff-dim">
            {formatZoom(view.span)} · {t('learn.orbit.radius2')}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2 text-[11.5px]">
          <p className="flex items-start gap-1.5 text-ff-dim">
            <MousePointerClick size={13} className="mt-0.5 shrink-0 text-ff-cyan" /> {t('learn.orbit.hint')}
          </p>
          <div className="flex flex-wrap gap-1">
            {SAMPLES.map((s) => (
              <Button
                key={s.label}
                size="xs"
                variant="subtle"
                onClick={() => void pick(s.x, s.y)}
                className="font-mono"
              >
                {s.label}
              </Button>
            ))}
          </div>
          {error ? <Note tone="err">{error}</Note> : null}
          {loading ? <span className="ff-pulse text-[11px] text-ff-mute">{t('common.loading')}</span> : null}
          {result ? (
            <div className="space-y-1.5">
              <div className="font-mono text-[11.5px] text-ff-ink">c = {formatComplex(result.x, result.y, 6)}</div>
              {result.bounded ? (
                <Chip tone="ok">{t('learn.orbit.bounded', { n: result.steps })}</Chip>
              ) : (
                <Chip tone="warn">{t('learn.orbit.escaped', { n: result.escaped_at ?? '?' })}</Chip>
              )}
              <p className="text-[10.5px] leading-relaxed text-ff-mute">
                {result.bounded ? t('learn.orbit.boundedNote') : t('learn.orbit.escapedNote')}
              </p>
              <table className="ff-table border border-ff-line">
                <thead>
                  <tr>
                    <th>n</th>
                    <th>zₙ</th>
                    <th className="num">|zₙ|</th>
                  </tr>
                </thead>
                <tbody>
                  {result.orbit.slice(0, 8).map(([x, y], i) => (
                    <tr key={i}>
                      <td className="font-mono">{i}</td>
                      <td className="font-mono text-[10.5px]">{formatComplex(x, y, 4)}</td>
                      <td className="num font-mono">{Math.hypot(x, y).toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Note>{t('learn.orbit.empty')}</Note>
          )}
        </div>
      </div>
    </DemoPanel>
  );
}
