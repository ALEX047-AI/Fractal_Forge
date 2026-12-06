import { useState } from 'react';
import { ArrowUpRight, Dices } from 'lucide-react';
import type { FractalParams } from '../../api/types';
import Thumb from '../Thumb';
import { Button, IconButton, Note } from '../ui';
import { paramsForFamily, sanitizeColor } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { demoParams } from './math';
import { DemoPanel } from './shared';
import { useOpenInStudio } from './hooks';

/** Four ways to generate a fractal, each rendered by the engine. */
export function ExamplesDemo() {
  const { t } = useFF();
  const openInStudio = useOpenInStudio();
  const [seed, setSeed] = useState(1);
  const items: { key: string; params: FractalParams; palette: string }[] = [
    {
      key: 'escape',
      params: demoParams({ fractal: 'mandelbrot', center_x: -0.6, center_y: 0, span: 3.4, max_iter: 250 }),
      palette: 'cosmic'
    },
    {
      key: 'newton',
      params: demoParams({
        fractal: 'newton',
        center_x: 0,
        center_y: 0,
        span: 3,
        newton_degree: 3,
        max_iter: 60,
        relax_re: 1,
        relax_im: 0
      }),
      palette: 'neon'
    },
    {
      key: 'recursive',
      params: demoParams({ fractal: 'koch', center_x: 0, center_y: 0, span: 2.6, depth: 5, fill: false }),
      palette: 'ocean'
    },
    {
      key: 'ifs',
      params: demoParams({ fractal: 'fern', center_x: 0.25, center_y: 5, span: 7.5, points: 300000, seed }),
      palette: 'viridis'
    }
  ];
  return (
    <DemoPanel title={t('learn.ex.title')}>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {items.map((it) => {
          const color = sanitizeColor({ palette: it.palette });
          return (
            <figure key={it.key} className="flex flex-col border border-ff-line bg-ff-bg">
              <button type="button" onClick={() => openInStudio(it.params, color)} title={t('common.openInStudio')}>
                <Thumb params={it.params} color={color} width={240} height={180} />
              </button>
              <figcaption className="flex flex-1 flex-col gap-0.5 px-1.5 py-1">
                <span className="flex items-center justify-between gap-1 text-[11px] font-medium text-ff-ink">
                  {t(`learn.ex.${it.key}`)}
                  <span className="flex items-center">
                    {it.key === 'ifs' ? (
                      <IconButton
                        icon={Dices}
                        label={t('learn.ex.reseed')}
                        onClick={() => setSeed((s) => (s * 7919 + 13) % 100000)}
                        className="h-6 w-6"
                        size={12}
                      />
                    ) : null}
                    <IconButton
                      icon={ArrowUpRight}
                      label={t('common.openInStudio')}
                      onClick={() => openInStudio(it.params, color)}
                      className="h-6 w-6"
                      size={12}
                    />
                  </span>
                </span>
                <span className="text-[10.5px] leading-snug text-ff-mute">{t(`learn.ex.${it.key}Note`)}</span>
                {it.key === 'ifs' ? <span className="font-mono text-[10px] text-ff-mute">seed = {seed}</span> : null}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </DemoPanel>
  );
}

/** Theoretical dimensions straight from the engine catalogue. */
export function DimensionTable() {
  const { t, label, catalog, catalogError } = useFF();
  const openInStudio = useOpenInStudio();
  if (!catalog)
    return (
      <DemoPanel title={t('learn.dim.title')}>
        {catalogError ? (
          <Note tone="err">{catalogError}</Note>
        ) : (
          <span className="ff-pulse text-[11px] text-ff-mute">{t('common.loading')}</span>
        )}
      </DemoPanel>
    );
  const rows = catalog.fractals.filter(
    (f) => f.dimension && (f.dimension.set !== undefined || f.dimension.boundary !== undefined)
  );
  return (
    <DemoPanel title={t('learn.dim.title')}>
      <div className="overflow-x-auto border border-ff-line">
        <table className="ff-table">
          <thead>
            <tr>
              <th>{t('common.family')}</th>
              <th className="num">{t('learn.dim.set')}</th>
              <th className="num">{t('learn.dim.boundary')}</th>
              <th>{t('learn.dim.formula')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((f) => (
              <tr key={f.id}>
                <td>
                  {label(f.name)}
                  {f.dimension?.note ? <div className="text-[10px] text-ff-mute">{label(f.dimension.note)}</div> : null}
                </td>
                <td className="num font-mono">{f.dimension?.set !== undefined ? f.dimension.set.toFixed(4) : '—'}</td>
                <td className="num font-mono">
                  {f.dimension?.boundary !== undefined ? f.dimension.boundary.toFixed(4) : '—'}
                </td>
                <td className="font-mono text-[10.5px]">{f.dimension?.formula || '—'}</td>
                <td className="text-right">
                  <Button
                    size="xs"
                    variant="ghost"
                    icon={ArrowUpRight}
                    onClick={() => openInStudio(paramsForFamily(f, demoParams({})))}
                  >
                    {t('learn.dim.open')}
                  </Button>
                </td>
              </tr>
            ))}
            {catalog.three_d
              .filter((s) => s.dimension?.set !== undefined)
              .map((s) => (
                <tr key={s.id}>
                  <td>
                    {label(s.name)} <span className="text-[10px] text-ff-mute">3D</span>
                  </td>
                  <td className="num font-mono">{s.dimension?.set?.toFixed(4)}</td>
                  <td className="num font-mono">—</td>
                  <td className="font-mono text-[10.5px]">{s.dimension?.formula || '—'}</td>
                  <td />
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[10.5px] leading-relaxed text-ff-mute">{t('learn.dim.note')}</p>
    </DemoPanel>
  );
}
