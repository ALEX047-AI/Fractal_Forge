import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import FractalCanvas from '../FractalCanvas';
import { IconButton, KeyValue, Slider } from '../ui';
import { sanitizeColor } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { demoParams, recursionStats, sci } from './math';
import { DemoPanel, Segmented } from './shared';
import { useOpenInStudio } from './hooks';

type Fam = 'sierpinski' | 'koch' | 'carpet';
const SETUP: Record<
  Fam,
  { max: number; view: { center_x: number; center_y: number; span: number }; palette: string; d: string }
> = {
  sierpinski: {
    max: 10,
    view: { center_x: 0, center_y: 0.2, span: 2.4 },
    palette: 'aurora',
    d: 'log 3 / log 2 ≈ 1.585'
  },
  koch: { max: 7, view: { center_x: 0, center_y: 0, span: 2.6 }, palette: 'ocean', d: 'log 4 / log 3 ≈ 1.262' },
  carpet: { max: 6, view: { center_x: 0, center_y: 0, span: 2.3 }, palette: 'scientific', d: 'log 8 / log 3 ≈ 1.893' }
};

export default function RecursionDemo() {
  const { t, label, spec } = useFF();
  const openInStudio = useOpenInStudio();
  const [fam, setFam] = useState<Fam>('sierpinski');
  const [depth, setDepth] = useState(3);
  const s = SETUP[fam];
  const d = Math.min(depth, s.max);
  const params = demoParams({ fractal: fam, ...s.view, depth: d, fill: false });
  const color = sanitizeColor({ palette: s.palette });
  const st = recursionStats(fam, d);

  return (
    <DemoPanel title={t('learn.rec.title')} onOpen={() => openInStudio(params, color)}>
      <div className="grid gap-2.5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="relative aspect-[4/3] w-full overflow-hidden border border-ff-line">
          <FractalCanvas params={params} color={color} interactive={false} maxPixels={700_000} />
          <div className="pointer-events-none absolute left-1.5 top-1.5 rounded-[3px] bg-ff-panel/85 px-1.5 py-0.5 font-mono text-[10.5px] text-ff-ink">
            n = {d}
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <Segmented<Fam>
            ariaLabel={t('common.family')}
            value={fam}
            onChange={(f) => {
              setFam(f);
              setDepth((v) => Math.min(v, SETUP[f].max));
            }}
            options={(['sierpinski', 'koch', 'carpet'] as Fam[]).map((f) => ({
              value: f,
              label: label(spec(f)?.name) || f
            }))}
          />
          <div>
            <div className="mb-1 flex items-center justify-between text-[10.5px] text-ff-mute">
              <span>{t('learn.rec.depth')}</span>
              <span className="flex items-center gap-1">
                <IconButton
                  icon={Minus}
                  label={t('learn.rec.less')}
                  disabled={d <= 0}
                  onClick={() => setDepth(Math.max(0, d - 1))}
                  className="h-6 w-6"
                  size={12}
                />
                <span className="w-5 text-center font-mono text-[12px] text-ff-ink">{d}</span>
                <IconButton
                  icon={Plus}
                  label={t('learn.rec.more')}
                  disabled={d >= s.max}
                  onClick={() => setDepth(Math.min(s.max, d + 1))}
                  className="h-6 w-6"
                  size={12}
                />
              </span>
            </div>
            <Slider label={t('learn.rec.depth')} value={d} min={0} max={s.max} step={1} onChange={setDepth} />
          </div>
          <div>
            <KeyValue
              label={t(
                fam === 'koch' ? 'learn.rec.segments' : fam === 'carpet' ? 'learn.rec.squares' : 'learn.rec.triangles'
              )}
              value={st.pieces.toLocaleString()}
            />
            <KeyValue label={t('learn.rec.scale')} value={sci(st.scale, 3)} />
            <KeyValue
              label={t(st.measureKind === 'area' ? 'learn.rec.area' : 'learn.rec.length')}
              value={sci(st.measure, 3)}
            />
            <KeyValue label={t('learn.rec.dimension')} value={s.d} />
          </div>
          <p className="text-[10.5px] leading-relaxed text-ff-mute">
            {t(st.measureKind === 'area' ? 'learn.rec.areaNote' : 'learn.rec.lengthNote')} {t('learn.rec.rasterNote')}
          </p>
        </div>
      </div>
    </DemoPanel>
  );
}
