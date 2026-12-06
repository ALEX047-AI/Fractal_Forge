/**
 * Palette Studio: gradient editor, colouring controls and live server-rendered previews.
 *
 * The editor works on a local copy; nothing changes in the project until
 * "Apply to project" (store.setColor, undoable). Custom palettes are stored in
 * the server library (store.savePalette, validated by the server).
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Download,
  FolderInput,
  Plus,
  RotateCcw,
  Save,
  StretchHorizontal,
  Trash2,
  Upload,
  Crosshair
} from 'lucide-react';
import { downloadBlob } from '../api/client';
import type { ColorMode, ColorParams, FractalParams, Interpolation, PaletteSpec, Stop } from '../api/types';
import FractalCanvas from '../components/FractalCanvas';
import Thumb from '../components/Thumb';
import GradientEditor from '../components/palette/GradientEditor';
import {
  INTERPOLATIONS,
  MAX_STOPS,
  MIN_STOPS,
  addStop,
  gradientCss,
  moveStop,
  normalizeHex,
  paletteToJson,
  parsePaletteJson,
  recolorStop,
  removeStop,
  roundPos,
  sameStops,
  slugify,
  sortWithIndex,
  distributeEvenly,
  type ParseIssue
} from '../components/palette/gradient';
import { useDebounced } from '../components/palette/useDebounced';
import {
  Button,
  Chip,
  Field,
  IconButton,
  Note,
  NumberInput,
  SectionTitle,
  Select,
  Slider,
  TextInput,
  Toggle
} from '../components/ui';
import { cn } from '../lib/cn';
import { reverseStops, sortStops } from '../lib/palettes';
import { useFF } from '../lib/store';
import type { ViewLike } from '../lib/view';

type ColoringFields = Pick<
  ColorParams,
  'color_mode' | 'color_density' | 'color_offset' | 'contrast' | 'invert' | 'interior_color'
>;

const COLOR_MODES: ColorMode[] = ['cyclic', 'normalized', 'log', 'histogram'];
const JULIA_PREVIEW: Partial<FractalParams> = {
  fractal: 'julia',
  c_re: -0.8,
  c_im: 0.156,
  center_x: 0,
  center_y: 0,
  span: 3.2,
  rotation: 0,
  max_iter: 300,
  escape_radius: 4
};

const coloringOf = (c: ColorParams): ColoringFields => ({
  color_mode: c.color_mode,
  color_density: c.color_density,
  color_offset: c.color_offset,
  contrast: c.contrast,
  invert: c.invert,
  interior_color: c.interior_color
});
const viewOf = (p: FractalParams): ViewLike => ({
  center_x: p.center_x,
  center_y: p.center_y,
  span: p.span,
  rotation: p.rotation
});
const cloneStops = (s: Stop[]) => s.map((x) => ({ pos: x.pos, color: x.color.toLowerCase() }));

export default function PaletteStudio() {
  const {
    t,
    label,
    params,
    color,
    setColor,
    palettes,
    customPalettes,
    activeStops,
    savePalette,
    deletePalette,
    notify,
    askConfirm,
    catalog
  } = useFF();

  const [stops, setStops] = useState<Stop[]>(() => cloneStops(activeStops));
  const [interp, setInterp] = useState<Interpolation>(color.interpolation);
  const [coloring, setColoring] = useState<ColoringFields>(() => coloringOf(color));
  const [sourceId, setSourceId] = useState<string>(color.palette);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState(0);
  const [edited, setEdited] = useState(false); // editor differs from the loaded/saved palette
  const [touched, setTouched] = useState(false); // user changed anything in the editor
  const [importErrors, setImportErrors] = useState<ParseIssue[] | null>(null);
  const [view, setView] = useState<ViewLike>(() => viewOf(params));
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const source = palettes.find((p) => p.id === sourceId);
  const builtins = palettes.filter((p) => !p.custom);

  // the catalogue may arrive after mount: follow the project palette until the user edits
  useEffect(() => {
    if (touched) return;
    setStops(cloneStops(activeStops));
    setInterp(color.interpolation);
    setColoring(coloringOf(color));
    setSourceId(color.palette);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStops, color.interpolation, color.palette]);

  useEffect(() => {
    if (touched || name) return;
    if (source) setName(source.custom ? label(source.name) : `${label(source.name)} · ${t('pstu.copySuffix')}`);
  }, [source, touched, name, label, t]);

  // follow the project view when the project fractal changes
  useEffect(() => {
    setView(viewOf(params));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.fractal, params.center_x, params.center_y, params.span, params.rotation]);

  // ---------------------------------------------------------------- editing helpers
  const editStops = (next: Stop[], sel?: number) => {
    setStops(next);
    if (sel !== undefined) setSelected(sel);
    setEdited(true);
    setTouched(true);
  };
  const commitOrder = () => {
    const res = sortWithIndex(stops, selected);
    setStops(res.stops);
    setSelected(res.index);
  };
  const editColoring = (patch: Partial<ColoringFields>) => {
    setColoring((c) => ({ ...c, ...patch }));
    setTouched(true);
  };

  const loadPalette = (p: PaletteSpec) => {
    const doLoad = () => {
      setStops(cloneStops(p.stops));
      setInterp(p.interpolation || 'linear');
      setSourceId(p.id);
      setName(p.custom ? label(p.name) : `${label(p.name)} · ${t('pstu.copySuffix')}`);
      setSelected(0);
      setEdited(false);
      setTouched(true);
      setImportErrors(null);
    };
    if (edited) {
      askConfirm({
        title: t('pstu.discardTitle'),
        message: t('pstu.discardMsg', { name: label(p.name) }),
        confirmLabel: t('pstu.discard'),
        onConfirm: doLoad
      });
    } else doLoad();
  };

  const revertToProject = () => {
    setStops(cloneStops(activeStops));
    setInterp(color.interpolation);
    setColoring(coloringOf(color));
    setSourceId(color.palette);
    setSelected(0);
    setEdited(false);
    setTouched(false);
    setName('');
    setImportErrors(null);
  };

  // ---------------------------------------------------------------- project sync
  const projectStops = color.stops && color.stops.length >= 2 ? color.stops : activeStops;
  const cur = coloringOf(color);
  const dirtyVsProject =
    !sameStops(stops, projectStops) ||
    interp !== color.interpolation ||
    (Object.keys(coloring) as (keyof ColoringFields)[]).some((k) => coloring[k] !== cur[k]);

  const apply = () => {
    setColor({ palette: sourceId, stops: sortStops(stops), interpolation: interp, ...coloring });
    notify(t('pstu.applied'), 'ok');
  };

  // ---------------------------------------------------------------- library
  const trimmed = name.trim();
  const nameOk = trimmed.length > 0 && trimmed.length <= 80;
  const canUpdate = !!source?.custom;

  const save = async (asNew: boolean) => {
    if (!nameOk) return;
    setBusy(true);
    const rec = await savePalette({
      ...(asNew ? {} : { id: sourceId }),
      name: [trimmed, trimmed],
      stops: sortStops(stops),
      interpolation: interp
    });
    setBusy(false);
    if (rec) {
      setSourceId(rec.id);
      setEdited(false);
      setTouched(true);
    }
  };

  const remove = (p: PaletteSpec) =>
    askConfirm({
      title: t('pstu.deleteTitle', { name: label(p.name) }),
      message: t('common.deleteConfirm'),
      confirmLabel: t('common.delete'),
      danger: true,
      onConfirm: () => {
        void deletePalette(p.id).then(() => notify(t('pstu.deleted'), 'info'));
      }
    });

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 256 * 1024) {
      setImportErrors([{ key: 'pstu.err.json' }]);
      notify(t('pstu.importFailed'), 'err');
      return;
    }
    const res = parsePaletteJson(await file.text());
    if (!res.ok) {
      setImportErrors(res.errors);
      notify(t('pstu.importFailed'), 'err');
      return;
    }
    setImportErrors(null);
    setStops(res.palette.stops);
    if (res.palette.interpolation) setInterp(res.palette.interpolation);
    if (res.palette.name) setName(res.palette.name.slice(0, 80));
    setSelected(0);
    setEdited(true);
    setTouched(true);
    notify(t('pstu.imported'), 'ok');
  };

  const onExport = () => {
    const n = trimmed || 'palette';
    downloadBlob(
      new Blob([paletteToJson(n, stops, interp)], { type: 'application/json' }),
      `palette-${slugify(n)}.json`
    );
  };

  // ---------------------------------------------------------------- previews
  const editorColor = useMemo<ColorParams>(
    () => ({ ...color, ...coloring, palette: sourceId, stops: sortStops(stops), interpolation: interp }),
    [color, coloring, sourceId, stops, interp]
  );
  const previewColor = useDebounced(editorColor, 140);
  const previewParams = useMemo<FractalParams>(
    () => ({ ...params, ...view, rotation: view.rotation ?? params.rotation }),
    [params, view]
  );

  const selIndex = Math.min(selected, stops.length - 1);
  // a gradient always has at least MIN_STOPS stops, but guard the editor against an empty draft
  const sel = selIndex >= 0 ? stops[selIndex] : undefined;
  const modes = catalog?.color_modes.length ? catalog.color_modes : COLOR_MODES;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* toolbar */}
      <div className="ff-scroll flex h-9 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-ff-line bg-ff-panel px-2">
        <span className="hidden text-[10.5px] uppercase tracking-[0.08em] text-ff-mute sm:inline">
          {t('pstu.interpolation')}
        </span>
        <Select<Interpolation>
          ariaLabel={t('pstu.interpolation')}
          value={interp}
          onChange={(v) => {
            setInterp(v);
            setEdited(true);
            setTouched(true);
          }}
          options={INTERPOLATIONS.map((v) => ({ value: v, label: t(`pstu.interp.${v}`) }))}
          className="w-[130px] shrink-0"
        />
        <Button
          size="xs"
          variant="ghost"
          icon={ArrowLeftRight}
          title={t('pstu.reverseHint')}
          onClick={() => editStops(reverseStops(stops), stops.length - 1 - selIndex)}
        >
          {t('pstu.reverse')}
        </Button>
        <Button
          size="xs"
          variant="ghost"
          icon={StretchHorizontal}
          title={t('pstu.distributeHint')}
          onClick={() => {
            const res = sortWithIndex(stops, selIndex);
            editStops(distributeEvenly(res.stops), res.index);
          }}
        >
          {t('pstu.distribute')}
        </Button>
        <Button size="xs" variant="ghost" icon={RotateCcw} title={t('pstu.revertHint')} onClick={revertToProject}>
          {t('pstu.revert')}
        </Button>
        <span className="mx-1 h-4 w-px shrink-0 bg-ff-line" />
        <Button size="xs" icon={Upload} onClick={() => fileRef.current?.click()} title={t('pstu.importFormat')}>
          {t('pstu.importJson')}
        </Button>
        <Button size="xs" icon={Download} onClick={onExport}>
          {t('pstu.exportJson')}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void onImport(e)}
        />
        <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-2">
          {dirtyVsProject ? (
            <Chip tone="warn">{t('pstu.pending')}</Chip>
          ) : (
            <Chip tone="ok">
              <Check size={10} /> {t('pstu.upToDate')}
            </Chip>
          )}
          <Button
            size="xs"
            variant="primary"
            icon={FolderInput}
            disabled={!dirtyVsProject}
            title={dirtyVsProject ? t('pstu.applyHint') : t('pstu.nothingToApply')}
            onClick={apply}
          >
            {t('pstu.apply')}
          </Button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* palette library */}
        <aside className="ff-scroll flex max-h-[260px] shrink-0 flex-col overflow-y-auto border-b border-ff-line bg-ff-panel lg:max-h-none lg:w-[228px] lg:border-b-0 lg:border-r">
          <div className="flex h-8 shrink-0 items-center justify-between border-b border-ff-line px-2.5">
            <span className="text-[10.5px] uppercase tracking-[0.08em] text-ff-mute">{t('pstu.builtin')}</span>
            <Chip>{builtins.length}</Chip>
          </div>
          {builtins.map((p) => (
            <PaletteRow
              key={p.id}
              p={p}
              active={p.id === sourceId}
              inProject={p.id === color.palette && !color.stops}
              onLoad={() => loadPalette(p)}
            />
          ))}
          <div className="flex h-8 shrink-0 items-center justify-between border-y border-ff-line px-2.5">
            <span className="text-[10.5px] uppercase tracking-[0.08em] text-ff-mute">{t('pstu.custom')}</span>
            <Chip tone="cyan">{customPalettes.length}</Chip>
          </div>
          {customPalettes.length === 0 ? (
            <p className="px-2.5 py-2 text-[10.5px] leading-relaxed text-ff-mute">{t('pstu.noCustom')}</p>
          ) : (
            customPalettes.map((p) => (
              <PaletteRow
                key={p.id}
                p={p}
                active={p.id === sourceId}
                inProject={p.id === color.palette}
                onLoad={() => loadPalette(p)}
                onDelete={() => remove(p)}
              />
            ))
          )}
        </aside>

        {/* editor + previews */}
        <div className="ff-scroll min-w-0 flex-1 space-y-2 p-2 lg:overflow-y-auto">
          <section className="border border-ff-line bg-ff-panel">
            <header className="flex h-8 items-center justify-between gap-2 border-b border-ff-line px-2.5">
              <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
                {t('pstu.gradient')}
              </h3>
              <span className="font-mono text-[10px] text-ff-mute">
                {t('pstu.stopsCount', { n: stops.length })} · {MIN_STOPS}–{MAX_STOPS}
              </span>
            </header>
            <div className="px-3 pb-2 pt-3">
              <GradientEditor
                stops={stops}
                interpolation={interp}
                selected={selIndex}
                onSelect={setSelected}
                onChange={(next, s) => editStops(next, s)}
                onCommit={commitOrder}
              />
              <p className="mt-1.5 text-[10.5px] text-ff-mute">{t('pstu.barHint')}</p>
            </div>
            <div className="border-t border-ff-line px-2.5 py-2">
              <SectionTitle>{t('pstu.stopsList')}</SectionTitle>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(138px,1fr))] gap-1">
                {stops.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelected(i)}
                    className={cn(
                      'flex items-center gap-1.5 border px-1.5 py-1 text-left transition-colors',
                      i === selIndex ? 'border-ff-accent/60 bg-ff-accent/10' : 'border-ff-line hover:bg-ff-raise'
                    )}
                  >
                    <span className="h-3.5 w-3.5 shrink-0 border border-ff-line" style={{ background: s.color }} />
                    <span className="font-mono text-[10px] text-ff-dim">{s.pos.toFixed(3)}</span>
                    <span className="ml-auto font-mono text-[9.5px] text-ff-mute">{s.color}</span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="border border-ff-line bg-ff-panel">
            <header className="flex h-8 items-center justify-between gap-2 border-b border-ff-line px-2.5">
              <h3 className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
                {t('pstu.preview')}
              </h3>
              <Button
                size="xs"
                variant="ghost"
                icon={Crosshair}
                title={t('pstu.resetViewHint')}
                onClick={() => setView(viewOf(params))}
              >
                {t('pstu.resetView')}
              </Button>
            </header>
            <div className="grid gap-px bg-ff-line xl:grid-cols-[1fr_280px]">
              <div className="h-[300px] bg-ff-bg sm:h-[360px]">
                <FractalCanvas params={previewParams} color={previewColor} onView={(v) => setView(v)} />
              </div>
              <div className="flex flex-col gap-1.5 bg-ff-panel p-2">
                <Thumb
                  params={JULIA_PREVIEW}
                  color={previewColor}
                  width={280}
                  height={180}
                  className="w-full border border-ff-line"
                  alt={t('pstu.juliaPreview')}
                />
                <span className="text-[10.5px] text-ff-mute">{t('pstu.juliaPreview')}</span>
                <div className="h-3 w-full border border-ff-line" style={{ background: gradientCss(stops, interp) }} />
                <p className="mt-auto text-[10.5px] leading-relaxed text-ff-mute">{t('pstu.previewHint')}</p>
                <p className="text-[10.5px] leading-relaxed text-ff-mute">{t('pstu.renderedBy')}</p>
              </div>
            </div>
          </section>
        </div>

        {/* inspector */}
        <aside className="ff-scroll shrink-0 border-t border-ff-line bg-ff-panel lg:w-[300px] lg:overflow-y-auto lg:border-l lg:border-t-0">
          <section className="border-b border-ff-line px-2.5 py-2.5">
            <SectionTitle right={<span className="font-mono text-[10px] text-ff-mute">#{selIndex + 1}</span>}>
              {t('pstu.selectedStop')}
            </SectionTitle>
            {sel ? (
              <StopEditor
                key={`${selIndex}-${stops.length}`}
                stop={sel}
                canDelete={stops.length > MIN_STOPS}
                canAdd={stops.length < MAX_STOPS}
                onColor={(c) => editStops(recolorStop(stops, selIndex, c))}
                onPos={(p) => {
                  const res = sortWithIndex(moveStop(stops, selIndex, p), selIndex);
                  editStops(res.stops, res.index);
                }}
                onDelete={() => {
                  const res = removeStop(stops, selIndex);
                  if (res) editStops(res.stops, res.index);
                }}
                onAdd={() => {
                  const sorted = sortWithIndex(stops, selIndex);
                  const a = sorted.stops[sorted.index];
                  const b = sorted.index + 1 < sorted.stops.length ? sorted.stops[sorted.index + 1] : null;
                  const pos = b
                    ? (a.pos + b.pos) / 2
                    : sorted.index > 0
                      ? (a.pos + sorted.stops[sorted.index - 1].pos) / 2
                      : 0.5;
                  const res = addStop(sorted.stops, pos, interp);
                  if (res) {
                    const fin = sortWithIndex(res.stops, res.index);
                    editStops(fin.stops, fin.index);
                  }
                }}
              />
            ) : null}
          </section>

          <section className="space-y-2 border-b border-ff-line px-2.5 py-2.5">
            <SectionTitle>{t('pstu.coloring')}</SectionTitle>
            <Field label={t('pstu.colorMode')}>
              <Select<ColorMode>
                value={coloring.color_mode}
                onChange={(v) => editColoring({ color_mode: v })}
                options={modes.map((m) => ({ value: m, label: t(`pstu.mode.${m}`) }))}
              />
            </Field>
            <p className="text-[10.5px] leading-relaxed text-ff-mute">{t(`pstu.modeHint.${coloring.color_mode}`)}</p>
            <SliderField
              label={t('pstu.density')}
              value={coloring.color_density}
              min={0.01}
              max={100}
              sliderMax={10}
              step={0.01}
              onChange={(v) => editColoring({ color_density: v })}
            />
            <SliderField
              label={t('pstu.offset')}
              value={coloring.color_offset}
              min={-10}
              max={10}
              sliderMin={-1}
              sliderMax={1}
              step={0.01}
              onChange={(v) => editColoring({ color_offset: v })}
            />
            <SliderField
              label={t('pstu.contrast')}
              value={coloring.contrast}
              min={0.1}
              max={10}
              sliderMax={4}
              step={0.01}
              onChange={(v) => editColoring({ contrast: v })}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-ff-dim">{t('pstu.invert')}</span>
              <Toggle
                checked={coloring.invert}
                label={t('pstu.invert')}
                onChange={(v) => editColoring({ invert: v })}
              />
            </div>
            <Field label={t('pstu.interior')}>
              <HexColorInput
                value={coloring.interior_color}
                onChange={(c) => editColoring({ interior_color: c })}
                ariaLabel={t('pstu.interior')}
              />
            </Field>
          </section>

          <section className="space-y-2 px-2.5 py-2.5">
            <SectionTitle>{t('pstu.library')}</SectionTitle>
            <Field label={t('pstu.name')}>
              <TextInput
                value={name}
                maxLength={80}
                onChange={(e) => {
                  setName(e.target.value);
                  setTouched(true);
                }}
                aria-invalid={!nameOk}
              />
            </Field>
            {!nameOk ? <p className="text-[10.5px] text-ff-err">{t('pstu.nameRequired')}</p> : null}
            <Button
              variant="outline"
              className="w-full"
              icon={Save}
              disabled={!nameOk || busy}
              title={nameOk ? undefined : t('pstu.nameRequired')}
              onClick={() => void save(true)}
            >
              {t('pstu.saveNew')}
            </Button>
            {canUpdate ? (
              <Button
                variant="subtle"
                className="w-full"
                icon={Save}
                disabled={!nameOk || busy}
                title={t('pstu.updateHint')}
                onClick={() => void save(false)}
              >
                {t('pstu.update', { name: label(source.name) })}
              </Button>
            ) : null}
            <p className="text-[10px] leading-relaxed text-ff-mute">{t('pstu.serverValidates')}</p>
            {importErrors ? (
              <Note tone="err">
                <p className="mb-1 font-medium">{t('pstu.importFailed')}</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {importErrors.map((e, i) => (
                    <li key={i}>{t(e.key, e.vars)}</li>
                  ))}
                </ul>
                <p className="mt-1 break-all font-mono text-[10px] opacity-80">{t('pstu.importFormat')}</p>
              </Note>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ pieces

function PaletteRow({
  p,
  active,
  inProject,
  onLoad,
  onDelete
}: {
  p: PaletteSpec;
  active: boolean;
  inProject: boolean;
  onLoad: () => void;
  onDelete?: () => void;
}) {
  const { t, label } = useFF();
  return (
    <div
      className={cn(
        'group flex items-stretch border-b border-ff-line/60',
        active ? 'bg-ff-accent/10' : 'hover:bg-ff-raise'
      )}
    >
      <button
        type="button"
        onClick={onLoad}
        title={t('pstu.loadPalette', { name: label(p.name) })}
        className="min-w-0 flex-1 px-2 py-1.5 text-left"
      >
        <span className="mb-1 flex items-center justify-between gap-1">
          <span className={cn('truncate text-[11px]', active ? 'text-ff-ink' : 'text-ff-dim group-hover:text-ff-ink')}>
            {label(p.name)}
          </span>
          {inProject ? (
            <span className="shrink-0 text-[9px] uppercase tracking-[0.06em] text-ff-ok">{t('pstu.inProject')}</span>
          ) : null}
        </span>
        <span
          className="block h-3.5 w-full border border-ff-line"
          style={{ background: gradientCss(p.stops, p.interpolation || 'linear') }}
        />
      </button>
      {onDelete ? (
        <IconButton
          icon={Trash2}
          label={t('common.delete')}
          onClick={onDelete}
          className="my-auto mr-1 shrink-0 hover:text-ff-err"
          size={12}
        />
      ) : null}
    </div>
  );
}

function StopEditor({
  stop,
  canDelete,
  canAdd,
  onColor,
  onPos,
  onDelete,
  onAdd
}: {
  stop: Stop;
  canDelete: boolean;
  canAdd: boolean;
  onColor: (c: string) => void;
  onPos: (p: number) => void;
  onDelete: () => void;
  onAdd: () => void;
}) {
  const { t } = useFF();
  return (
    <div className="space-y-2">
      <Field label={t('pstu.color')}>
        <HexColorInput value={stop.color} onChange={onColor} ariaLabel={t('pstu.color')} />
      </Field>
      <Field label={t('pstu.position')} hint={`${(stop.pos * 100).toFixed(1)}%`}>
        <NumberInput
          value={stop.pos}
          min={0}
          max={1}
          step={0.01}
          onChange={(v) => onPos(roundPos(v))}
          ariaLabel={t('pstu.position')}
        />
      </Field>
      <div className="flex gap-1.5">
        <Button
          size="xs"
          icon={Plus}
          className="flex-1"
          disabled={!canAdd}
          title={canAdd ? t('pstu.addStopHint') : t('pstu.maxStops', { max: MAX_STOPS })}
          onClick={onAdd}
        >
          {t('pstu.addStop')}
        </Button>
        <Button
          size="xs"
          variant="danger"
          icon={Trash2}
          className="flex-1"
          disabled={!canDelete}
          title={canDelete ? undefined : t('pstu.minStops')}
          onClick={onDelete}
        >
          {t('pstu.deleteStop')}
        </Button>
      </div>
    </div>
  );
}

/** Native colour picker + validated hex text field. */
function HexColorInput({
  value,
  onChange,
  ariaLabel
}: {
  value: string;
  onChange: (c: string) => void;
  ariaLabel: string;
}) {
  const { t } = useFF();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const norm = normalizeHex(draft);
  const commit = () => {
    if (norm && norm !== value.toLowerCase()) onChange(norm);
    else if (!norm) setDraft(value);
  };
  return (
    <div>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : '#000000'}
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.value.toLowerCase())}
          className="h-7 w-10 shrink-0 cursor-pointer rounded-[2px] border border-ff-line bg-ff-bg p-0.5"
        />
        <TextInput
          mono
          value={draft}
          aria-label={`${ariaLabel} · ${t('pstu.hex')}`}
          aria-invalid={!norm}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
          className={cn(!norm && 'border-ff-err/70 text-ff-err')}
          maxLength={7}
        />
      </div>
      {!norm ? <p className="mt-0.5 text-[10px] text-ff-err">{t('pstu.hexInvalid')}</p> : null}
    </div>
  );
}

/** Slider over a convenient range + exact numeric input over the full server range. */
function SliderField({
  label,
  value,
  min,
  max,
  sliderMin,
  sliderMax,
  step,
  onChange
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  sliderMin?: number;
  sliderMax?: number;
  step: number;
  onChange: (v: number) => void;
}) {
  const lo = sliderMin ?? min;
  const hi = sliderMax ?? max;
  return (
    <Field label={label}>
      <div className="grid grid-cols-[1fr_72px] items-center gap-1.5">
        <Slider
          label={label}
          value={Math.min(hi, Math.max(lo, value))}
          min={lo}
          max={hi}
          step={step}
          onChange={(v) => onChange(+v.toFixed(4))}
        />
        <NumberInput value={value} min={min} max={max} step={step} onChange={onChange} ariaLabel={label} />
      </div>
    </Field>
  );
}
