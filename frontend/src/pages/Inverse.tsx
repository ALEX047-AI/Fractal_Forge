/**
 * Inverse Fractal Design: edit a target structure (binary mask in a fixed viewport)
 * and let the backend search mathematical parameters whose set reproduces it.
 * The output is always a reproducible parameter set, never an edited raster.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dices,
  FileJson,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  ImageUp,
  Play,
  RefreshCw,
  Save,
  ScanSearch,
  Sparkles,
  Wand2
} from 'lucide-react';
import { downloadBlob, isAbort, renderImage, errorText } from '../api/client';
import {
  inverseApi,
  type ExperimentDoc,
  type InverseCandidate,
  type InverseCatalog,
  type InverseResult,
  type InverseSettings,
  type InverseView
} from '../api/inverse';
import type { FractalParams } from '../api/types';
import Benchmarks from '../components/inverse/Benchmarks';
import Experiments from '../components/inverse/Experiments';
import FormulaDiscovery from '../components/inverse/FormulaDiscovery';
import Help from '../components/inverse/Help';
import MaskEditor, { type SourceMask } from '../components/inverse/MaskEditor';
import Results from '../components/inverse/Results';
import {
  DEFAULT_SETTINGS,
  EDIT_RESOLUTIONS,
  JULIA_PRESETS,
  PRESET_VIEW,
  SEARCH_RESOLUTIONS,
  WEIGHT_KEYS,
  WEIGHT_MAX,
  WEIGHT_STEP,
  buildJobBody,
  candidatesCsv,
  experimentJson,
  fmtNum,
  restoreSettings,
  settingsErrors,
  settingsFromCatalog,
  slugify,
  startPoint,
  toggleFamily,
  type EncodedLayers
} from '../components/inverse/lib';
import { countInside, emptyLayers, resampleLayers, resample, type Layers } from '../components/inverse/mask';
import { decodeMask, encodeMask } from '../components/inverse/png';
import { useLayers } from '../components/inverse/useLayers';
import { ConfigSection, Hint, JobBar } from '../components/research/parts';
import { useJob } from '../components/research/useJob';
import {
  Button,
  Chip,
  EmptyState,
  Field,
  IconButton,
  NumberInput,
  Note,
  Select,
  Slider,
  Tabs,
  TextInput,
  Toggle
} from '../components/ui';
import { cn } from '../lib/cn';
import { sanitizeParams } from '../lib/defaults';
import { renderRequest, useFF } from '../lib/store';

type SourceKind = 'studio' | 'preset' | 'image' | 'experiment';
interface Source {
  kind: SourceKind;
  label: string;
  /** fractal parameters (for param sources): used for the colour underlay and local search start */
  params: FractalParams | null;
  /** uploaded image (object URL + file) */
  imageUrl?: string;
  file?: File;
}
interface RunRec {
  result: InverseResult;
  target: string;
  view: InverseView;
  settings: InverseSettings;
}
type ImageMode = 'otsu' | 'threshold';

const viewOf = (p: Partial<FractalParams>): InverseView => ({
  center_x: p.center_x ?? 0,
  center_y: p.center_y ?? 0,
  span: p.span ?? 3.2,
  rotation: p.rotation ?? 0
});

function encodeLayers(l: Layers): EncodedLayers {
  return {
    target: encodeMask(l.target, l.size),
    roi: countInside(l.roi) ? encodeMask(l.roi, l.size) : null,
    protected: countInside(l.protected) ? encodeMask(l.protected, l.size) : null
  };
}

export default function Inverse() {
  const { t, label, params: studioParams, color, loadState, notify } = useFF();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'design' | 'formula' | 'bench'>('design');
  const [catalog, setCatalog] = useState<InverseCatalog | null>(null);
  const [catErr, setCatErr] = useState<string | null>(null);
  const [settings, setSettings] = useState<InverseSettings>(DEFAULT_SETTINGS);
  const ed = useLayers(DEFAULT_SETTINGS.edit_resolution);
  const [source, setSource] = useState<Source | null>(null);
  const [sourceMask, setSourceMask] = useState<SourceMask | null>(null);
  const [view, setView] = useState<InverseView>(PRESET_VIEW);
  const [viewDraft, setViewDraft] = useState<InverseView>(PRESET_VIEW);
  const [underlay, setUnderlay] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [srcErr, setSrcErr] = useState<string | null>(null);
  const [imgMode, setImgMode] = useState<ImageMode>('otsu');
  const [imgThreshold, setImgThreshold] = useState(0.5);
  const [imgInvert, setImgInvert] = useState(false);
  const [run, setRun] = useState<RunRec | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [showExp, setShowExp] = useState(false);
  const [expRefresh, setExpRefresh] = useState(0);
  const [expName, setExpName] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const fileRef = useRef<HTMLInputElement | null>(null);
  const job = useJob<InverseResult>();
  const size = ed.layers.size;

  // ------------------------------------------------------------------ catalogue
  const loadCatalog = useCallback(async () => {
    setCatErr(null);
    try {
      const c = await inverseApi.catalog();
      setCatalog(c);
      setSettings((s) => settingsFromCatalog(c, s));
    } catch (e) {
      setCatErr(errorText(e));
    }
  }, []);
  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);
  const famName = useCallback(
    (id: string) => {
      const f = catalog?.families.find((x) => x.id === id);
      return f ? label(f.name) : id;
    },
    [catalog, label]
  );

  // ------------------------------------------------------------------ colour underlay for parameter sources
  useEffect(() => {
    if (!source?.params) return undefined;
    const ctrl = new AbortController();
    let url: string | null = null;
    const p = { ...source.params, ...view };
    renderImage(renderRequest(sanitizeParams(p), color, 512, 512), ctrl.signal)
      .then((r) => {
        url = r.url;
        setUnderlay(r.url);
      })
      .catch((e: unknown) => {
        if (!isAbort(e)) setUnderlay(null);
      });
    return () => {
      ctrl.abort();
      const shown = url;
      // the next underlay replaces this one shortly; keep it until the <img> has switched
      if (shown) setTimeout(() => URL.revokeObjectURL(shown), 2000);
    };
  }, [source, view, color]);
  useEffect(() => {
    if (source?.kind === 'image' && source.imageUrl) setUnderlay(source.imageUrl);
    else if (!source) setUnderlay(null);
  }, [source]);
  useEffect(
    () => () => {
      if (source?.imageUrl) URL.revokeObjectURL(source.imageUrl);
    },
    [source]
  );

  // ------------------------------------------------------------------ sources
  const installMask = useCallback(
    (mask: Uint8Array, n: number) => {
      setSourceMask({ mask, size: n });
      const l = emptyLayers(n);
      l.target.set(mask);
      ed.replace(l, true);
    },
    [ed]
  );

  const loadParams = useCallback(
    async (p: FractalParams, kind: SourceKind, lbl: string, n = size) => {
      setBusy(true);
      setSrcErr(null);
      try {
        const v = viewOf(p);
        const r = await inverseApi.maskFromParams(p, n, n);
        const { mask } = await decodeMask(r.mask, n);
        setView(v);
        setViewDraft(v);
        setSource({ kind, label: lbl, params: p });
        setSettings((s) => ({
          ...s,
          max_iter: Math.min(p.max_iter || s.max_iter, 5000),
          escape_radius: p.escape_radius || s.escape_radius
        }));
        installMask(mask, n);
      } catch (e) {
        setSrcErr(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [size, installMask]
  );

  const fromStudio = () =>
    void loadParams({ ...studioParams }, 'studio', `${t('inverse.src.studio')} · ${studioParams.fractal}`);
  const fromPreset = (c_re: number, c_im: number, id: string) =>
    void loadParams(
      sanitizeParams({
        ...studioParams,
        fractal: 'julia',
        c_re,
        c_im,
        ...PRESET_VIEW,
        max_iter: 200,
        escape_radius: 4
      }),
      'preset',
      `${t(`inverse.preset.${id}`)} · c = ${c_re} ${c_im < 0 ? '−' : '+'} ${Math.abs(c_im)}i`
    );

  const processImage = useCallback(
    async (file: File, n = size) => {
      setBusy(true);
      setSrcErr(null);
      try {
        const r = await inverseApi.maskFromImage(file, {
          width: n,
          height: n,
          mode: imgMode,
          threshold: imgThreshold,
          invert: imgInvert
        });
        const { mask } = await decodeMask(r.mask, n);
        setSource((prev) =>
          prev?.kind === 'image' && prev.file === file
            ? prev
            : {
                kind: 'image',
                label: `${t('inverse.src.image')} · ${file.name}`,
                params: null,
                file,
                imageUrl: URL.createObjectURL(file)
              }
        );
        installMask(mask, n);
      } catch (e) {
        setSrcErr(errorText(e));
      } finally {
        setBusy(false);
      }
    },
    [size, imgMode, imgThreshold, imgInvert, installMask, t]
  );

  const applyView = () => {
    if (!(viewDraft.span > 0)) return;
    if (source?.params) void loadParams({ ...source.params, ...viewDraft }, source.kind, source.label);
    else {
      setView(viewDraft);
      notify(t('inverse.viewApplied'), 'info');
    }
  };

  const changeResolution = async (n: number) => {
    if (n === size) return;
    const next = resampleLayers(ed.get(), n);
    ed.replace(next, true);
    setSettings((s) => ({ ...s, edit_resolution: n }));
    // refresh the source underlay mask at the new resolution (the edited target is resampled)
    try {
      if (source?.params) {
        const r = await inverseApi.maskFromParams({ ...source.params, ...view }, n, n);
        setSourceMask({ mask: (await decodeMask(r.mask, n)).mask, size: n });
      } else if (sourceMask) {
        setSourceMask({ mask: resample(sourceMask.mask, sourceMask.size, n), size: n });
      }
    } catch (e) {
      setSrcErr(errorText(e));
    }
  };

  // ------------------------------------------------------------------ search
  const targetPixels = useMemo(() => countInside(ed.layers.target), [ed.layers, ed.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = useMemo(
    () => startPoint(catalog, settings.families, (source?.params || {}) as Record<string, unknown>),
    [catalog, settings.families, source]
  );
  const errors = source ? settingsErrors(settings, targetPixels, size * size) : ['inverse.err.noSource'];
  const set = <K extends keyof InverseSettings>(k: K, v: InverseSettings[K]) => setSettings((s) => ({ ...s, [k]: v }));

  const getTarget = (): string | null => {
    const l = ed.get();
    const n = countInside(l.target);
    return source && n > 0 && n < l.size * l.size ? encodeMask(l.target, l.size) : null;
  };

  const startSearch = async () => {
    const enc = encodeLayers(ed.get());
    const snapshot = { ...settings };
    const v = { ...view };
    const body = buildJobBody(snapshot, enc, v, start);
    const final = await job.run(() => inverseApi.job(body));
    if (final?.status === 'completed' && final.result) {
      setRun({ result: final.result, target: enc.target, view: v, settings: snapshot });
      if (!expName) setExpName(source?.label || 'inverse');
    }
  };

  useEffect(() => {
    if (!job.running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [job.running]);
  const elapsed = job.job?.started
    ? ((job.job.finished ? job.job.finished * 1000 : now) - job.job.started * 1000) / 1000
    : null;

  // ------------------------------------------------------------------ actions
  // candidate params already contain the (possibly aligned) view
  const openParams = (p: Record<string, unknown>) => {
    loadState(p);
    notify(t('inverse.openedInStudio'), 'ok');
    void navigate('/studio');
  };

  const storedSettings = (): Record<string, unknown> => ({
    ...settings,
    source: source ? { kind: source.kind, label: source.label, params: source.params } : null,
    source_mask: sourceMask ? encodeMask(sourceMask.mask, sourceMask.size) : null
  });

  const saveExperiment = async () => {
    const enc = encodeLayers(ed.get());
    const name = expName.trim() || source?.label || 'inverse';
    try {
      await inverseApi.saveExperiment({
        name,
        target: enc.target,
        roi: enc.roi,
        protected: enc.protected,
        view,
        settings: storedSettings(),
        result: run?.result || null,
        source: source ? { kind: source.kind, label: source.label, params: source.params } : null
      });
      notify(t('inverse.exp.saved'), 'ok');
      setExpRefresh((n) => n + 1);
      setShowExp(true);
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };

  const openExperiment = async (doc: ExperimentDoc) => {
    try {
      const tg = await decodeMask(doc.target);
      const n = tg.size;
      const l = emptyLayers(n);
      l.target.set(tg.mask);
      if (doc.roi) l.roi.set((await decodeMask(doc.roi, n)).mask);
      if (doc.protected) l.protected.set((await decodeMask(doc.protected, n)).mask);
      const st = doc.settings;
      const restored = restoreSettings(st, settings);
      const src = st.source as { kind?: SourceKind; label?: string; params?: FractalParams | null } | null | undefined;
      const sm = typeof st.source_mask === 'string' ? await decodeMask(st.source_mask, n) : null;
      const v = { ...PRESET_VIEW, ...doc.view };
      setView(v);
      setViewDraft(v);
      setSettings({ ...restored, edit_resolution: n });
      setSource({
        kind: 'experiment',
        label: `${doc.name}${src?.label ? ` (${src.label})` : ''}`,
        params: src?.params || null
      });
      setSourceMask(sm ? { mask: sm.mask, size: n } : null);
      if (!src?.params) setUnderlay(null);
      ed.replace(l, true);
      setRun(doc.result ? { result: doc.result, target: doc.target, view: v, settings: restored } : null);
      setExpName(doc.name);
      notify(t('inverse.exp.opened'), 'ok');
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };

  const baseName = `inverse_${slugify(expName || source?.label || 'experiment')}`;
  const exportJson = () => {
    const enc = encodeLayers(ed.get());
    const text = experimentJson(
      expName || source?.label || 'inverse',
      enc,
      view,
      { ...settings, ...storedSettings() },
      run?.result || null
    );
    downloadBlob(new Blob([text], { type: 'application/json' }), `${baseName}.json`);
  };
  const exportCsv = () => {
    if (!run) return;
    downloadBlob(
      // BOM so spreadsheet programs detect UTF-8
      new Blob(['\uFEFF', candidatesCsv(run.result.candidates)], { type: 'text/csv;charset=utf-8' }),
      `${baseName}_candidates.csv`
    );
  };

  const methods = catalog?.methods || ['multilevel', 'differential_evolution', 'random'];

  // ------------------------------------------------------------------ config panel
  const config = (
    <>
      <ConfigSection title={t('inverse.cfg.source')}>
        <div className="grid grid-cols-2 gap-1">
          <Button size="sm" icon={Sparkles} onClick={fromStudio} disabled={busy} title={t('inverse.src.studioHint')}>
            {t('inverse.src.studio')}
          </Button>
          <Button size="sm" icon={ImageUp} onClick={() => fileRef.current?.click()} disabled={busy}>
            {t('inverse.src.upload')}
          </Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/bmp,image/gif"
          className="hidden"
          aria-label={t('inverse.src.upload')}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void processImage(f);
          }}
        />
        <div className="grid grid-cols-[1fr_auto] items-end gap-1.5">
          <Field label={t('inverse.img.mode')}>
            <Select
              value={imgMode}
              onChange={setImgMode}
              ariaLabel={t('inverse.img.mode')}
              options={[
                { value: 'otsu', label: t('inverse.img.otsu') },
                { value: 'threshold', label: t('inverse.img.threshold') }
              ]}
            />
          </Field>
          <div className="flex items-center gap-1.5 pb-1 text-[11px] text-ff-dim">
            {t('inverse.img.invert')}
            <Toggle checked={imgInvert} onChange={setImgInvert} label={t('inverse.img.invert')} />
          </div>
        </div>
        <Hint>{t('inverse.img.hint')}</Hint>
        {imgMode === 'threshold' ? (
          <Field label={t('inverse.img.thresholdValue')} hint={imgThreshold.toFixed(2)}>
            <Slider
              value={imgThreshold}
              min={0.02}
              max={0.98}
              step={0.01}
              onChange={setImgThreshold}
              label={t('inverse.img.thresholdValue')}
            />
          </Field>
        ) : null}
        {source?.kind === 'image' && source.file ? (
          <Button
            size="xs"
            icon={RefreshCw}
            onClick={() => source.file && void processImage(source.file)}
            disabled={busy}
          >
            {t('inverse.img.reapply')}
          </Button>
        ) : null}
        <div>
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{t('inverse.src.presets')}</div>
          <div className="grid grid-cols-2 gap-1">
            {JULIA_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={busy}
                onClick={() => fromPreset(p.c_re, p.c_im, p.id)}
                className="rounded-[3px] border border-ff-line bg-ff-raise px-1.5 py-1 text-left transition-colors hover:border-ff-accent/60 disabled:opacity-40"
              >
                <div className="text-[11px] text-ff-ink">{t(`inverse.preset.${p.id}`)}</div>
                <div className="font-mono text-[9.5px] text-ff-mute">
                  {p.c_re} {p.c_im < 0 ? '−' : '+'} {Math.abs(p.c_im)}i
                </div>
              </button>
            ))}
          </div>
        </div>
        {source ? (
          <Hint>
            {t('inverse.src.current')}: <span className="text-ff-dim">{source.label}</span>
          </Hint>
        ) : (
          <Hint>{t('inverse.src.none')}</Hint>
        )}
        {srcErr ? <Note tone="err">{srcErr}</Note> : null}
      </ConfigSection>

      <ConfigSection title={t('inverse.cfg.view')}>
        <div className="grid grid-cols-2 gap-1.5">
          <Field label="center x">
            <NumberInput
              value={viewDraft.center_x}
              onChange={(v) => setViewDraft({ ...viewDraft, center_x: v })}
              step={0.05}
              ariaLabel="center x"
            />
          </Field>
          <Field label="center y">
            <NumberInput
              value={viewDraft.center_y}
              onChange={(v) => setViewDraft({ ...viewDraft, center_y: v })}
              step={0.05}
              ariaLabel="center y"
            />
          </Field>
          <Field label="span">
            <NumberInput
              value={viewDraft.span}
              onChange={(v) => setViewDraft({ ...viewDraft, span: v })}
              min={1e-9}
              step={0.1}
              ariaLabel="span"
            />
          </Field>
          <Field label={t('inverse.editRes')}>
            <Select
              value={String(size)}
              onChange={(v) => void changeResolution(Number(v))}
              ariaLabel={t('inverse.editRes')}
              disabled={busy}
              options={EDIT_RESOLUTIONS.map((r) => ({ value: String(r), label: `${r} × ${r}` }))}
            />
          </Field>
        </div>
        <Button
          size="xs"
          onClick={applyView}
          disabled={
            busy ||
            (viewDraft.center_x === view.center_x &&
              viewDraft.center_y === view.center_y &&
              viewDraft.span === view.span)
          }
        >
          {source?.params ? t('inverse.applyViewRebuild') : t('inverse.applyView')}
        </Button>
        <Hint>{t('inverse.viewHint')}</Hint>
      </ConfigSection>

      <ConfigSection title={t('inverse.cfg.search')}>
        <div>
          <div className="mb-1 text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{t('inverse.families')}</div>
          {catalog ? (
            <div className="space-y-0.5" role="group" aria-label={t('inverse.families')}>
              {catalog.families.map((f) => (
                <label
                  key={f.id}
                  className="flex cursor-pointer items-start gap-1.5 rounded-[3px] px-1 py-0.5 hover:bg-ff-raise"
                >
                  <input
                    type="checkbox"
                    className="mt-[3px] accent-[rgb(var(--ff-accent))]"
                    checked={settings.families.includes(f.id)}
                    onChange={() => set('families', toggleFamily(settings.families, f.id))}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11px] text-ff-ink">{label(f.name)}</span>
                    <span className="block font-mono text-[9.5px] text-ff-mute">
                      {f.formula} · {f.params.map((p) => p.name).join(', ')} · k={f.complexity}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          ) : catErr ? (
            <Note tone="err">
              {t('inverse.catalogError')}: {catErr}{' '}
              <button type="button" className="underline" onClick={() => void loadCatalog()}>
                {t('app.retry')}
              </button>
            </Note>
          ) : (
            <Hint>…</Hint>
          )}
        </div>
        <Field label={t('inverse.method')}>
          <Select
            value={settings.method}
            onChange={(v) => set('method', v)}
            ariaLabel={t('inverse.method')}
            options={methods.map((m) => ({ value: m, label: t(`inverse.method.${m}`) }))}
          />
        </Field>
        <Hint>{t(`inverse.method.${settings.method}.help`)}</Hint>
        <div className="grid grid-cols-2 gap-1.5">
          <Field label={t('inverse.budget')} hint="10–20000">
            <NumberInput
              value={settings.budget}
              onChange={(v) => set('budget', v)}
              min={10}
              max={20000}
              integer
              step={100}
              ariaLabel={t('inverse.budget')}
            />
          </Field>
          <Field label="top-k" hint="1–20">
            <NumberInput
              value={settings.top_k}
              onChange={(v) => set('top_k', v)}
              min={1}
              max={20}
              integer
              ariaLabel="top-k"
            />
          </Field>
          <Field label={t('common.seed')}>
            <div className="flex gap-1">
              <NumberInput
                value={settings.seed}
                onChange={(v) => set('seed', v)}
                min={0}
                max={2147483647}
                integer
                ariaLabel={t('common.seed')}
              />
              <IconButton
                icon={Dices}
                label={t('inverse.newSeed')}
                onClick={() => set('seed', Math.floor(Math.random() * 2 ** 31))}
              />
            </div>
          </Field>
          <Field label={t('inverse.searchRes')}>
            <Select
              value={String(settings.resolution)}
              onChange={(v) => set('resolution', Number(v))}
              ariaLabel={t('inverse.searchRes')}
              options={[...new Set([...SEARCH_RESOLUTIONS, settings.resolution])]
                .sort((a, b) => a - b)
                .map((r) => ({ value: String(r), label: `${r}px` }))}
            />
          </Field>
          <Field label="max_iter">
            <NumberInput
              value={settings.max_iter}
              onChange={(v) => set('max_iter', v)}
              min={10}
              max={20000}
              integer
              step={50}
              ariaLabel="max_iter"
            />
          </Field>
          <Field label={t('inverse.align')}>
            <Select
              value={settings.align}
              onChange={(v) => set('align', v)}
              ariaLabel={t('inverse.align')}
              options={[
                { value: 'none', label: t('inverse.align.none') },
                { value: 'similarity', label: t('inverse.align.similarity') }
              ]}
            />
          </Field>
        </div>
        <Hint>{t(`inverse.align.${settings.align}.help`)}</Hint>
        <div className="space-y-1 border border-ff-line/70 p-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-ff-dim">
            <span>{t('inverse.local')}</span>
            <Toggle
              checked={settings.local && start !== null}
              onChange={(v) => set('local', v)}
              label={t('inverse.local')}
              disabled={start === null}
            />
          </div>
          {settings.local && start ? (
            <Field label={t('inverse.localRadius')} hint={settings.local_radius.toFixed(3)}>
              <Slider
                value={settings.local_radius}
                min={0.005}
                max={0.5}
                step={0.005}
                onChange={(v) => set('local_radius', v)}
                label={t('inverse.localRadius')}
              />
            </Field>
          ) : null}
          <Hint>
            {start
              ? `${t('inverse.localStart')}: ${Object.entries(start)
                  .map(([k, v]) => `${k}=${fmtNum(v, 4)}`)
                  .join(', ')}`
              : t('inverse.localNoStart')}
          </Hint>
        </div>
      </ConfigSection>

      <ConfigSection
        title={t('inverse.cfg.weights')}
        right={
          <Button size="xs" variant="ghost" onClick={() => set('weights', settingsFromCatalog(catalog).weights)}>
            {t('common.reset')}
          </Button>
        }
      >
        {WEIGHT_KEYS.map((k) => (
          <Field
            key={k}
            label={<span title={t(`inverse.w.${k}.help`)}>{t(`inverse.w.${k}`)}</span>}
            hint={settings.weights[k].toFixed(k === 'complexity' ? 3 : 1)}
          >
            <Slider
              value={settings.weights[k]}
              min={0}
              max={WEIGHT_MAX[k]}
              step={WEIGHT_STEP[k]}
              label={t(`inverse.w.${k}`)}
              onChange={(v) => set('weights', { ...settings.weights, [k]: v })}
            />
          </Field>
        ))}
      </ConfigSection>

      <ConfigSection title={t('inverse.cfg.run')}>
        {errors.map((e) => (
          <Note key={e} tone="warn">
            {t(e)}
          </Note>
        ))}
        <Button
          variant="primary"
          size="md"
          className="w-full"
          icon={Play}
          onClick={() => void startSearch()}
          disabled={job.running || busy || errors.length > 0 || !catalog}
        >
          {t('inverse.run')}
        </Button>
        <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
        {job.job ? (
          <div className="flex flex-wrap gap-x-3 font-mono text-[10px] text-ff-mute">
            {elapsed !== null ? (
              <span>
                {t('inverse.elapsed')}: {elapsed.toFixed(1)} s
              </span>
            ) : null}
            {job.job.message ? <span>{job.job.message}</span> : null}
          </div>
        ) : null}
      </ConfigSection>
    </>
  );

  // ------------------------------------------------------------------ main column
  const actions = (
    <>
      <TextInput
        value={expName}
        onChange={(e) => setExpName(e.target.value)}
        placeholder={t('inverse.exp.name')}
        aria-label={t('inverse.exp.name')}
        className="w-[220px]"
      />
      <Button size="sm" variant="primary" icon={Save} onClick={() => void saveExperiment()} disabled={!source}>
        {t('inverse.exp.save')}
      </Button>
      <Button size="sm" icon={FileJson} onClick={exportJson} disabled={!source}>
        JSON
      </Button>
      <Button size="sm" icon={FileSpreadsheet} onClick={exportCsv} disabled={!run}>
        CSV
      </Button>
    </>
  );

  const design = (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      {showExp ? (
        <aside className="ff-scroll order-3 w-full shrink-0 border-t border-ff-line bg-ff-panel p-2 lg:order-first lg:w-[230px] lg:overflow-y-auto lg:border-r lg:border-t-0">
          <Experiments refreshKey={expRefresh} onOpen={(d) => void openExperiment(d)} />
        </aside>
      ) : null}
      <div className="ff-scroll order-2 min-w-0 flex-1 space-y-2 p-2 lg:order-1 lg:overflow-y-auto">
        {showHelp ? <Help /> : null}
        {catErr && !catalog ? (
          <Note tone="err">
            {t('inverse.catalogError')}: {catErr}
          </Note>
        ) : null}
        {source ? (
          <MaskEditor
            ed={ed}
            source={sourceMask}
            underlay={underlay}
            underlayContain={source.kind === 'image'}
            active={tab === 'design'}
            loading={busy}
          />
        ) : (
          <section className="border border-ff-line bg-ff-panel">
            <EmptyState
              icon={Wand2}
              title={t('inverse.emptyTitle')}
              description={t('inverse.emptyText')}
              action={
                <div className="flex flex-wrap justify-center gap-1.5">
                  <Button size="sm" variant="primary" icon={Sparkles} onClick={fromStudio} disabled={busy}>
                    {t('inverse.src.studio')}
                  </Button>
                  <Button size="sm" icon={ImageUp} onClick={() => fileRef.current?.click()} disabled={busy}>
                    {t('inverse.src.upload')}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => fromPreset(JULIA_PRESETS[1].c_re, JULIA_PRESETS[1].c_im, JULIA_PRESETS[1].id)}
                    disabled={busy}
                  >
                    {t(`inverse.preset.${JULIA_PRESETS[1].id}`)}
                  </Button>
                </div>
              }
            />
            {srcErr ? (
              <div className="px-3 pb-3">
                <Note tone="err">{srcErr}</Note>
              </div>
            ) : null}
          </section>
        )}
        {run ? (
          <Results
            result={run.result}
            target={run.target}
            famName={famName}
            onOpen={(c: InverseCandidate) => openParams(c.params)}
            actions={actions}
          />
        ) : source ? (
          <section className="border border-ff-line bg-ff-panel p-2">
            <p className="mb-1.5 text-[11px] text-ff-mute">{t('inverse.noRunYet')}</p>
            <div className="flex flex-wrap gap-1.5">{actions}</div>
          </section>
        ) : null}
        {!showHelp ? (
          <button
            type="button"
            className="text-[10.5px] text-ff-mute underline-offset-2 hover:text-ff-dim hover:underline"
            onClick={() => setShowHelp(true)}
          >
            {t('inverse.help.show')}
          </button>
        ) : null}
      </div>
      <aside className="ff-scroll order-1 w-full shrink-0 border-b border-ff-line bg-ff-panel lg:order-2 lg:w-[300px] lg:overflow-y-auto lg:border-b-0 lg:border-l">
        {config}
      </aside>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-end gap-x-3 gap-y-1 border-b border-ff-line bg-ff-panel px-2.5 pt-1.5">
        <div className="flex items-center gap-2 pb-1.5">
          <ScanSearch size={14} className="text-ff-accent" aria-hidden />
          <h1 className="text-[12.5px] font-semibold text-ff-ink">{t('nav.inverse')}</h1>
          {run ? (
            <Chip tone={run.result.reachable ? 'ok' : 'warn'}>
              {run.result.reachable ? t('inverse.chip.reachable') : t('inverse.chip.unreachable')}
            </Chip>
          ) : null}
        </div>
        <div className="min-w-0 flex-1 [&>div]:border-b-0">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { value: 'design', label: t('inverse.tab.design') },
              { value: 'formula', label: t('inverse.tab.formula') },
              { value: 'bench', label: t('inverse.tab.bench') }
            ]}
          />
        </div>
        <div className={cn('flex items-center gap-1 pb-1', tab !== 'design' && 'invisible')}>
          <Button
            size="xs"
            variant={showExp ? 'subtle' : 'ghost'}
            icon={FolderOpen}
            onClick={() => setShowExp((v) => !v)}
            aria-pressed={showExp}
          >
            {t('inverse.exp.title')}
          </Button>
          <IconButton
            icon={HelpCircle}
            label={t('inverse.help.title')}
            active={showHelp}
            onClick={() => setShowHelp((v) => !v)}
          />
        </div>
      </div>
      <div
        className={cn('min-h-0 flex-1 flex-col', tab === 'design' ? 'flex' : 'hidden')}
        role="tabpanel"
        aria-label={t('inverse.tab.design')}
      >
        {design}
      </div>
      <div
        className={cn('min-h-0 flex-1 flex-col', tab === 'formula' ? 'flex' : 'hidden')}
        role="tabpanel"
        aria-label={t('inverse.tab.formula')}
      >
        <FormulaDiscovery
          catalog={catalog}
          view={view}
          base={{ max_iter: settings.max_iter, escape_radius: settings.escape_radius }}
          getTarget={getTarget}
          onOpen={openParams}
        />
      </div>
      <div
        className={cn('min-h-0 flex-1 flex-col', tab === 'bench' ? 'flex' : 'hidden')}
        role="tabpanel"
        aria-label={t('inverse.tab.bench')}
      >
        <Benchmarks />
      </div>
    </div>
  );
}
