import { useNavigate } from 'react-router-dom';
import { Bookmark as BookmarkIcon, Palette as PaletteIcon, RotateCcw, Save, Sigma } from 'lucide-react';
import type { ColorMode, FractalId, FractalParams, Interpolation } from '../../api/types';
import { useFF } from '../../lib/store';
import { paletteCss } from '../../lib/palettes';
import { coordDigits, formatZoom, REFERENCE_SPAN } from '../../lib/view';
import { Button, Chip, Field, NumberInput, SectionTitle, Select, Slider, Toggle } from '../ui';
import ParamEditor from './ParamEditor';

const GROUPS: { key: string; ids: FractalId[] }[] = [
  {
    key: 'studio.groupEscape',
    ids: ['mandelbrot', 'julia', 'burningship', 'multibrot', 'multijulia', 'tricorn', 'phoenix']
  },
  { key: 'studio.groupOther', ids: ['newton', 'lyapunov', 'formula'] },
  { key: 'studio.groupGeometric', ids: ['sierpinski', 'carpet', 'cantor', 'koch', 'dragon', 'fern'] }
];

export default function StudioInspector({
  supersample,
  onSupersample
}: {
  supersample: number;
  onSupersample: (v: number) => void;
}) {
  const navigate = useNavigate();
  const {
    t,
    label,
    params,
    color,
    setParams,
    setColor,
    checkpoint,
    spec,
    selectFractal,
    resetParams,
    palettes,
    activeStops,
    saveFractal,
    addBookmark,
    notify
  } = useFF();
  const s = spec(params.fractal);
  const change = (patch: Partial<FractalParams>, record: boolean) => setParams(patch, record);
  const geometric = s?.kind === 'mask' || s?.kind === 'density';
  const digits = coordDigits(params.span);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-8 shrink-0 items-center justify-between border-b border-ff-line px-2.5">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ff-mute">
          {t('studio.inspector')}
        </span>
        <Chip tone="accent">{s ? label(s.name) : params.fractal}</Chip>
      </div>
      <div className="ff-scroll flex-1 overflow-y-auto">
        <section className="border-b border-ff-line px-2.5 py-2.5">
          <SectionTitle>{t('studio.type')}</SectionTitle>
          {GROUPS.map((g) => (
            <div key={g.key} className="mb-1.5">
              <div className="mb-1 text-[9.5px] uppercase tracking-[0.08em] text-ff-mute/80">{t(g.key)}</div>
              <div className="grid grid-cols-3 gap-1">
                {g.ids.map((id) => {
                  const sp = spec(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      title={sp ? label(sp.formula) : undefined}
                      onClick={() => selectFractal(id)}
                      className={`truncate rounded-[3px] border px-1 py-[5px] text-[10.5px] transition-colors ${
                        params.fractal === id
                          ? 'border-ff-accent/60 bg-ff-accent/15 text-ff-ink'
                          : 'border-ff-line bg-ff-bg text-ff-dim hover:bg-ff-raise hover:text-ff-ink'
                      }`}
                    >
                      {sp ? label(sp.name).split(' (')[0] : id}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {s ? <p className="mt-1 font-mono text-[10.5px] leading-snug text-ff-dim">{label(s.formula)}</p> : null}
        </section>

        <section className="border-b border-ff-line px-2.5 py-2.5">
          <SectionTitle
            right={
              <button
                type="button"
                onClick={resetParams}
                className="inline-flex items-center gap-1 text-[10px] text-ff-mute hover:text-ff-accent"
              >
                <RotateCcw size={11} /> {t('studio.resetParams')}
              </button>
            }
          >
            {t('studio.params')}
          </SectionTitle>
          <div className="space-y-2">
            {params.fractal === 'formula' ? (
              <div className="space-y-1.5 border border-ff-line bg-ff-bg/60 p-2">
                <div className="font-mono text-[11px] text-ff-ink">z ← {params.formula}</div>
                <div className="text-[10px] text-ff-mute">
                  {t('studio.formulaMode')}: {params.formula_mode}
                </div>
                <Button size="xs" variant="subtle" icon={Sigma} onClick={() => navigate('/formula')}>
                  {t('studio.editFormula')}
                </Button>
              </div>
            ) : null}
            {(s?.params || []).map((p) => (
              <ParamEditor key={p.key} spec={p} params={params} onChange={change} onCommit={checkpoint} />
            ))}
            {params.fractal === 'formula' && params.formula_mode === 'julia' ? (
              <div className="grid grid-cols-2 gap-1.5">
                <Field label="Re(c)">
                  <NumberInput value={params.c_re} step={0.001} onChange={(v) => change({ c_re: v }, true)} />
                </Field>
                <Field label="Im(c)">
                  <NumberInput value={params.c_im} step={0.001} onChange={(v) => change({ c_im: v }, true)} />
                </Field>
              </div>
            ) : null}
            {s?.kind === 'escape' || s?.kind === 'newton' ? (
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{t('studio.smooth')}</span>
                <Toggle
                  checked={params.smooth}
                  onChange={(v) => change({ smooth: v }, true)}
                  label={t('studio.smooth')}
                />
              </div>
            ) : null}
            {geometric ? <p className="text-[10.5px] leading-snug text-ff-mute">{t('studio.geometricNote')}</p> : null}
          </div>
        </section>

        <section className="border-b border-ff-line px-2.5 py-2.5">
          <SectionTitle>{t('studio.view')}</SectionTitle>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <Field label={t('studio.centerX')}>
                <NumberInput
                  value={+params.center_x.toFixed(digits)}
                  step={params.span / 100}
                  onChange={(v) => change({ center_x: v }, true)}
                />
              </Field>
              <Field label={t('studio.centerY')}>
                <NumberInput
                  value={+params.center_y.toFixed(digits)}
                  step={params.span / 100}
                  onChange={(v) => change({ center_y: v }, true)}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Field label={t('studio.span')} hint={formatZoom(params.span)}>
                <NumberInput
                  value={+params.span.toPrecision(8)}
                  min={1e-13}
                  max={1e4}
                  step={params.span / 10}
                  onChange={(v) => change({ span: v }, true)}
                />
              </Field>
              <Field label={t('studio.zoom')}>
                <NumberInput
                  value={+(REFERENCE_SPAN / params.span).toPrecision(6)}
                  min={1e-4}
                  max={1e14}
                  onChange={(v) => change({ span: REFERENCE_SPAN / v }, true)}
                />
              </Field>
            </div>
            <Field label={t('studio.rotation')} hint={`${params.rotation.toFixed(1)}°`}>
              <Slider
                label={t('studio.rotation')}
                value={params.rotation}
                min={-180}
                max={180}
                step={0.5}
                onChange={(v) => change({ rotation: v }, false)}
                onCommit={checkpoint}
              />
            </Field>
          </div>
        </section>

        <section className="border-b border-ff-line px-2.5 py-2.5">
          <SectionTitle
            right={
              <button
                type="button"
                onClick={() => navigate('/palette')}
                className="inline-flex items-center gap-1 text-[10px] text-ff-mute hover:text-ff-accent"
              >
                <PaletteIcon size={11} /> {t('studio.openPalette')}
              </button>
            }
          >
            {t('studio.coloring')}
          </SectionTitle>
          <div className="space-y-2">
            <Field label={t('common.palette')}>
              <Select
                value={color.stops ? '__custom' : color.palette}
                onChange={(v) => v !== '__custom' && setColor({ palette: v, stops: null })}
                options={[
                  ...(color.stops ? [{ value: '__custom', label: t('studio.customStops') }] : []),
                  ...palettes.map((p) => ({ value: p.id, label: label(p.name) }))
                ]}
              />
            </Field>
            <div
              className="h-4 w-full rounded-[2px] border border-ff-line"
              style={{ background: paletteCss(activeStops, '90deg', color.interpolation) }}
            />
            <div className="grid grid-cols-2 gap-1.5">
              <Field label={t('studio.colorMode')}>
                <Select<ColorMode>
                  value={color.color_mode}
                  onChange={(v) => setColor({ color_mode: v })}
                  options={(['cyclic', 'normalized', 'log', 'histogram'] as ColorMode[]).map((m) => ({
                    value: m,
                    label: t(`color.${m}`)
                  }))}
                />
              </Field>
              <Field label={t('studio.interp')}>
                <Select<Interpolation>
                  value={color.interpolation}
                  onChange={(v) => setColor({ interpolation: v })}
                  options={(['linear', 'smooth', 'step'] as Interpolation[]).map((m) => ({
                    value: m,
                    label: t(`interp.${m}`)
                  }))}
                />
              </Field>
            </div>
            <Field label={t('studio.density')} hint={color.color_density.toFixed(2)}>
              <Slider
                label={t('studio.density')}
                value={Math.log10(color.color_density)}
                min={-1.5}
                max={1.5}
                step={0.01}
                onChange={(v) => setColor({ color_density: +Math.pow(10, v).toFixed(3) }, false)}
                onCommit={checkpoint}
              />
            </Field>
            <Field label={t('studio.offset')} hint={color.color_offset.toFixed(2)}>
              <Slider
                label={t('studio.offset')}
                value={color.color_offset}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => setColor({ color_offset: v }, false)}
                onCommit={checkpoint}
              />
            </Field>
            <Field label={t('studio.contrast')} hint={`${color.contrast.toFixed(2)}×`}>
              <Slider
                label={t('studio.contrast')}
                value={color.contrast}
                min={0.3}
                max={3}
                step={0.05}
                onChange={(v) => setColor({ contrast: v }, false)}
                onCommit={checkpoint}
              />
            </Field>
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] text-ff-mute">{t('studio.invert')}</span>
              <Toggle checked={color.invert} onChange={(v) => setColor({ invert: v })} label={t('studio.invert')} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] text-ff-mute">
                {geometric ? t('studio.background') : t('studio.interior')}
              </span>
              <input
                type="color"
                value={color.interior_color}
                aria-label={t('studio.interior')}
                onChange={(e) => setColor({ interior_color: e.target.value })}
                className="h-6 w-10 cursor-pointer rounded-[2px] border border-ff-line bg-ff-bg"
              />
            </div>
          </div>
        </section>

        <section className="border-b border-ff-line px-2.5 py-2.5">
          <SectionTitle>{t('studio.rendering')}</SectionTitle>
          <Field label={t('studio.supersample')}>
            <Select
              value={String(supersample)}
              onChange={(v) => onSupersample(Number(v))}
              options={[
                { value: '1', label: t('studio.ss1') },
                { value: '2', label: '2×2' },
                { value: '3', label: '3×3' }
              ]}
            />
          </Field>
          <p className="mt-1.5 text-[10.5px] leading-snug text-ff-mute">{t('studio.progressiveNote')}</p>
        </section>

        <div className="grid grid-cols-2 gap-1.5 px-2.5 py-2">
          <Button variant="subtle" size="xs" icon={Save} onClick={() => void saveFractal()}>
            {t('studio.saveGallery')}
          </Button>
          <Button
            variant="subtle"
            size="xs"
            icon={BookmarkIcon}
            onClick={() => {
              addBookmark();
              notify(t('studio.bookmarkSaved'), 'ok');
            }}
          >
            {t('studio.bookmark')}
          </Button>
        </div>
      </div>
    </div>
  );
}
