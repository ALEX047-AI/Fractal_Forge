import { useEffect, useState } from 'react';
import { api, isAbort, errorText } from '../../api/client';
import FractalCanvas from '../FractalCanvas';
import { Button, Chip, Field, Note, NumberInput } from '../ui';
import { sanitizeColor } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { formatComplex, planeToScreen } from '../../lib/view';
import { demoParams } from './math';
import { DemoPanel } from './shared';
import { useElementSize, useOpenInStudio } from './hooks';

const M_PARAMS = demoParams({ fractal: 'mandelbrot', center_x: -0.6, center_y: 0, span: 3.2, max_iter: 200 });
const M_COLOR = sanitizeColor({ palette: 'mono', interior_color: '#1b2233' });
const J_COLOR = sanitizeColor({ palette: 'cosmic' });
const CHECK_STEPS = 1000;

const SAMPLES: { key: string; re: number; im: number }[] = [
  { key: 'learn.julia.rabbit', re: -0.123, im: 0.745 },
  { key: 'learn.julia.dendrite', re: 0, im: 1 },
  { key: 'learn.julia.basilica', re: -1, im: 0 },
  { key: 'learn.julia.sanmarco', re: -0.75, im: 0 },
  { key: 'learn.julia.siegel', re: -0.390540870218399, im: -0.586787907346969 },
  { key: 'learn.julia.dust', re: 0.3, im: 0.5 }
];

export default function JuliaDemo() {
  const { t } = useFF();
  const openInStudio = useOpenInStudio();
  const [c, setC] = useState<{ re: number; im: number }>({ re: -0.123, im: 0.745 });
  const [member, setMember] = useState<{ bounded: boolean; escaped_at: number | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const overlay = useElementSize<HTMLDivElement>();
  const julia = demoParams({
    fractal: 'julia',
    center_x: 0,
    center_y: 0,
    span: 3.4,
    max_iter: 400,
    c_re: c.re,
    c_im: c.im
  });

  useEffect(() => {
    const ctrl = new AbortController();
    setMember(null);
    setError(null);
    api
      .orbit(M_PARAMS, c.re, c.im, CHECK_STEPS, ctrl.signal)
      .then((r) => setMember({ bounded: r.bounded, escaped_at: r.escaped_at }))
      .catch((e: unknown) => {
        if (!isAbort(e)) setError(errorText(e));
      });
    return () => ctrl.abort();
  }, [c.re, c.im]);

  const mark = overlay.w ? planeToScreen(M_PARAMS, c.re, c.im, overlay.w, overlay.h) : null;

  return (
    <DemoPanel title={t('learn.julia.title')} onOpen={() => openInStudio(julia, J_COLOR)}>
      <div className="grid gap-2.5 md:grid-cols-2">
        <div>
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.06em] text-ff-mute">{t('learn.julia.left')}</div>
          <div className="relative aspect-[4/3] w-full overflow-hidden border border-ff-line">
            <FractalCanvas
              params={M_PARAMS}
              color={M_COLOR}
              onPick={(pt) => setC({ re: +pt.x.toFixed(6), im: +pt.y.toFixed(6) })}
              maxPixels={500_000}
            >
              <div ref={overlay.ref} className="pointer-events-none absolute inset-0">
                {mark ? (
                  <svg width={overlay.w} height={overlay.h} className="absolute inset-0" aria-hidden>
                    <line
                      x1={mark.px - 9}
                      x2={mark.px + 9}
                      y1={mark.py}
                      y2={mark.py}
                      stroke="rgb(var(--ff-accent))"
                      strokeWidth={1.6}
                    />
                    <line
                      y1={mark.py - 9}
                      y2={mark.py + 9}
                      x1={mark.px}
                      x2={mark.px}
                      stroke="rgb(var(--ff-accent))"
                      strokeWidth={1.6}
                    />
                    <circle cx={mark.px} cy={mark.py} r={4} fill="none" stroke="#fff" strokeWidth={1} />
                  </svg>
                ) : null}
              </div>
            </FractalCanvas>
          </div>
        </div>
        <div>
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.06em] text-ff-mute">
            {t('learn.julia.right', { c: formatComplex(c.re, c.im, 4) })}
          </div>
          <div className="relative aspect-[4/3] w-full overflow-hidden border border-ff-line">
            <FractalCanvas params={julia} color={J_COLOR} interactive={false} maxPixels={600_000} />
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-end gap-2">
        <div className="w-[130px]">
          <Field label="Re(c)">
            <NumberInput
              value={c.re}
              step={0.01}
              min={-2.5}
              max={2.5}
              onChange={(re) => setC((p) => ({ ...p, re }))}
              ariaLabel="Re(c)"
            />
          </Field>
        </div>
        <div className="w-[130px]">
          <Field label="Im(c)">
            <NumberInput
              value={c.im}
              step={0.01}
              min={-2.5}
              max={2.5}
              onChange={(im) => setC((p) => ({ ...p, im }))}
              ariaLabel="Im(c)"
            />
          </Field>
        </div>
        <div className="flex flex-wrap gap-1">
          {SAMPLES.map((s) => (
            <Button
              key={s.key}
              size="xs"
              variant={s.re === c.re && s.im === c.im ? 'cyan' : 'subtle'}
              onClick={() => setC({ re: s.re, im: s.im })}
            >
              {t(s.key)}
            </Button>
          ))}
        </div>
      </div>
      <div className="mt-2">
        {error ? (
          <Note tone="err">{error}</Note>
        ) : member ? (
          member.bounded ? (
            <Note tone="ok">
              <Chip tone="ok">c ∈ M</Chip> {t('learn.julia.inside', { n: CHECK_STEPS })}
            </Note>
          ) : (
            <Note tone="warn">
              <Chip tone="warn">c ∉ M</Chip> {t('learn.julia.outside', { n: member.escaped_at ?? '?' })}
            </Note>
          )
        ) : (
          <span className="ff-pulse text-[11px] text-ff-mute">{t('common.loading')}</span>
        )}
      </div>
    </DemoPanel>
  );
}
