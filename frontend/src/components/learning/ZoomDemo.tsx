import { useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { FractalParams } from '../../api/types';
import FractalCanvas from '../FractalCanvas';
import Thumb from '../Thumb';
import { Button, Chip } from '../ui';
import { cn } from '../../lib/cn';
import { sanitizeColor } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { formatComplex, formatZoom, planeToScreen } from '../../lib/view';
import { demoParams, zoomToward } from './math';
import { DemoPanel, Segmented } from './shared';
import { useElementSize, useOpenInStudio } from './hooks';

type Target = 'sierpinski' | 'mandelbrot';
const SQ3 = Math.sqrt(3);
const SETUP: Record<
  Target,
  { base: FractalParams; anchor: [number, number]; factor: number; palette: string; maxSteps: number }
> = {
  sierpinski: {
    base: demoParams({ fractal: 'sierpinski', center_x: 0, center_y: 0.2, span: 2.4, depth: 24 }),
    anchor: [-1, -SQ3 / 3],
    factor: 2,
    palette: 'aurora',
    maxSteps: 14
  },
  mandelbrot: {
    base: demoParams({ fractal: 'mandelbrot', center_x: -0.6, center_y: 0, span: 3.4, max_iter: 300 }),
    anchor: [-1.7548776662, 0],
    factor: 4,
    palette: 'deepspace',
    maxSteps: 12
  }
};
const STRIP = 6;

function stepParams(target: Target, step: number): FractalParams {
  const s = SETUP[target];
  const v = zoomToward(s.base, s.anchor[0], s.anchor[1], s.factor, step);
  const extra = target === 'mandelbrot' ? { max_iter: Math.min(3000, 300 + 150 * step) } : {};
  return { ...s.base, ...v, ...extra };
}

export default function ZoomDemo() {
  const { t } = useFF();
  const openInStudio = useOpenInStudio();
  const [target, setTarget] = useState<Target>('sierpinski');
  const [step, setStep] = useState(0);
  const overlay = useElementSize<HTMLDivElement>();
  const s = SETUP[target];
  const params = stepParams(target, step);
  const color = sanitizeColor({ palette: s.palette });
  const mark = overlay.w ? planeToScreen(params, s.anchor[0], s.anchor[1], overlay.w, overlay.h) : null;

  return (
    <DemoPanel title={t('learn.zoom.title')} onOpen={() => openInStudio(params, color)}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmented<Target>
          ariaLabel={t('learn.zoom.target')}
          value={target}
          onChange={(v) => {
            setTarget(v);
            setStep(0);
          }}
          options={[
            { value: 'sierpinski', label: t('learn.zoom.exact') },
            { value: 'mandelbrot', label: t('learn.zoom.quasi') }
          ]}
        />
        <Button
          size="xs"
          variant="primary"
          icon={ZoomIn}
          disabled={step >= s.maxSteps}
          onClick={() => setStep(step + 1)}
        >
          ×{s.factor}
        </Button>
        <Button size="xs" icon={ZoomOut} disabled={step <= 0} onClick={() => setStep(step - 1)}>
          ÷{s.factor}
        </Button>
        <Button size="xs" variant="ghost" icon={RotateCcw} disabled={step === 0} onClick={() => setStep(0)}>
          {t('common.reset')}
        </Button>
        <Chip tone="cyan">
          {t('learn.zoom.level')}: {formatZoom(params.span, s.base.span)}
        </Chip>
        <Chip>
          {s.factor}^{step}
        </Chip>
      </div>
      <div className="relative aspect-[16/9] w-full overflow-hidden border border-ff-line">
        <FractalCanvas params={params} color={color} interactive={false} maxPixels={900_000}>
          <div ref={overlay.ref} className="pointer-events-none absolute inset-0">
            {mark ? (
              <svg width={overlay.w} height={overlay.h} className="absolute inset-0" aria-hidden>
                <circle cx={mark.px} cy={mark.py} r={7} fill="none" stroke="rgb(var(--ff-accent))" strokeWidth={1.5} />
              </svg>
            ) : null}
          </div>
        </FractalCanvas>
        <div className="pointer-events-none absolute bottom-1.5 left-1.5 rounded-[3px] bg-ff-panel/85 px-1.5 py-0.5 font-mono text-[10px] text-ff-dim">
          {t('learn.zoom.anchor')}: {formatComplex(s.anchor[0], s.anchor[1], 6)}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {Array.from({ length: STRIP }, (_, i) => (
          <button
            key={`${target}-${i}`}
            type="button"
            onClick={() => setStep(i)}
            className={cn(
              'border text-left',
              i === step ? 'border-ff-accent' : 'border-ff-line hover:border-ff-accent/50'
            )}
            title={`${s.factor}^${i}`}
          >
            <Thumb params={stepParams(target, i)} color={color} width={160} height={90} />
            <span className="block px-1 py-0.5 font-mono text-[9.5px] text-ff-mute">×{s.factor ** i}</span>
          </button>
        ))}
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-ff-mute">
        {t(target === 'sierpinski' ? 'learn.zoom.exactNote' : 'learn.zoom.quasiNote')}
      </p>
    </DemoPanel>
  );
}
