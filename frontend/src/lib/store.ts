/**
 * Global application state (React context).
 *
 * - the current fractal (math params) and colouring, with undo/redo history;
 * - project metadata, bookmarks, experiments, discoveries, animation, 3D settings
 *   (all part of the project file);
 * - user library on the server (custom palettes, formulas, gallery favourites);
 * - UI state: language, theme, notifications, dialogs, render status.
 *
 * Working state is persisted to localStorage (debounced) and, when changed,
 * to the server autosave slot.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, downloadBlob, errorText, setApiLanguage } from '../api/client';
import type {
  Bookmark,
  Catalog,
  ColorParams,
  FractalId,
  FractalParams,
  FractalSpec,
  Health,
  Keyframe,
  PaletteSpec,
  ProjectFile,
  RenderRequest,
  SavedExperiment,
  SavedFormula,
  Stop
} from '../api/types';
import type { ComputeMode } from '../components/gpu2d/engine';
import { DEFAULT_COLOR, DEFAULT_PARAMS, paramsForFamily, sanitizeColor, sanitizeParams } from './defaults';
import { label as labelOf, translate, type Lang, type Pair } from './i18n';
import { hexToRgb } from './palettes';
import { reconcileHp } from './view';

const STORAGE_KEY = 'fractalforge.v2';
export const ACCENTS = ['#8B5CF6', '#22D3EE', '#34D399', '#FBBF24', '#F87171', '#60A5FA'];

export type Tone = 'info' | 'ok' | 'warn' | 'err';
export interface Notice {
  id: string;
  text: string;
  tone: Tone;
}
export interface ConfirmOptions {
  title?: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
}
export type RenderState = 'idle' | 'rendering' | 'done' | 'cancelled' | 'error';
export interface Status {
  render: RenderState;
  time: number;
  width: number;
  height: number;
  coords: { x: number; y: number } | null;
  engine: string;
  progress: number;
  precisionOk: boolean;
}
export interface Settings {
  previewScale: number; // fraction of canvas size used for the first progressive pass
  supersample: number;
  autosave: boolean;
  reducedMotion: boolean;
  showAxes: boolean;
  exportWidth: number;
  exportHeight: number;
  /** 2D compute mode in the Studio: auto / server CPU / browser GPU (WebGL) */
  computeMode: ComputeMode;
}
export interface AnimationState {
  keyframes: Keyframe[];
  duration: number;
  fps: number;
}
export interface SavedFractal {
  id: string;
  name: string;
  params: FractalParams;
  color: ColorParams;
  ts: number;
  favorite?: boolean;
  source?: string;
}
export interface Discovery {
  id: string;
  name: string;
  params: Partial<FractalParams>;
  metrics: Record<string, number | null>;
  thumbnail?: string;
  config?: Record<string, unknown>;
  ts: number;
}
interface ProjectMeta {
  id: string | null;
  name: string;
  modified: number | null;
  dirty: boolean;
  notes: string;
}
interface Snapshot {
  params: FractalParams;
  color: ColorParams;
}

const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** Working state kept in localStorage; any field may be missing or stale (older versions, manual edits). */
interface PersistedState {
  lang: unknown;
  theme: unknown;
  accent: unknown;
  settings: Partial<Settings>;
  params: Partial<FractalParams>;
  color: Partial<ColorParams>;
  project: ProjectMeta;
  bookmarks: Bookmark[];
  experiments: SavedExperiment[];
  discoveries: Discovery[];
  animation: AnimationState;
  studio3d: Record<string, unknown>;
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

const DEFAULT_ANIMATION: AnimationState = { keyframes: [], duration: 6, fps: 24 };

const DEFAULT_SETTINGS: Settings = {
  previewScale: 0.25,
  supersample: 1,
  autosave: true,
  reducedMotion: false,
  showAxes: false,
  exportWidth: 3840,
  exportHeight: 2160,
  computeMode: 'auto'
};

/** State and actions of the whole application; mounted once by FFProvider. */
export function useFFState() {
  const [saved] = useState(loadPersisted);
  const [lang, setLangState] = useState<Lang>(() => {
    const initial: Lang = saved.lang === 'en' ? 'en' : 'ru';
    // Set synchronously: children start their first requests in effects that run before this
    // provider's effects, and they must already carry the right Accept-Language.
    setApiLanguage(initial);
    return initial;
  });
  const setLang = useCallback((next: Lang) => {
    setApiLanguage(next);
    setLangState(next);
  }, []);
  const [theme, setTheme] = useState<'dark' | 'light'>(saved.theme === 'light' ? 'light' : 'dark');
  const [accent, setAccent] = useState<string>(typeof saved.accent === 'string' ? saved.accent : ACCENTS[0]);
  const [settings, setSettingsState] = useState<Settings>(() => {
    const merged = { ...DEFAULT_SETTINGS, ...saved.settings };
    if (!['auto', 'cpu', 'gpu'].includes(merged.computeMode)) merged.computeMode = 'auto';
    return merged;
  });

  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [history, setHistory] = useState<{ cur: Snapshot; past: Snapshot[]; future: Snapshot[] }>({
    cur: { params: sanitizeParams(saved.params), color: sanitizeColor(saved.color) },
    past: [],
    future: []
  });
  const [project, setProject] = useState<ProjectMeta>(
    () =>
      saved.project ?? {
        id: null,
        name: translate(lang, 'projects.defaultName'),
        modified: null,
        dirty: false,
        notes: ''
      }
  );
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(saved.bookmarks ?? []);
  const [experiments, setExperiments] = useState<SavedExperiment[]>(saved.experiments ?? []);
  const [discoveries, setDiscoveries] = useState<Discovery[]>(saved.discoveries ?? []);
  const [animation, setAnimationState] = useState<AnimationState>(saved.animation ?? DEFAULT_ANIMATION);
  const [studio3d, setStudio3dState] = useState<Record<string, unknown>>(saved.studio3d ?? {});

  // server library
  const [customPalettes, setCustomPalettes] = useState<PaletteSpec[]>([]);
  const [formulas, setFormulas] = useState<SavedFormula[]>([]);
  const [savedFractals, setSavedFractals] = useState<SavedFractal[]>([]);

  const [status, setStatusState] = useState<Status>({
    render: 'idle',
    time: 0,
    width: 0,
    height: 0,
    coords: null,
    engine: '—',
    progress: 0,
    precisionOk: true
  });
  const [notifications, setNotifications] = useState<Notice[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [projectDialog, setProjectDialog] = useState<null | { mode: 'new' | 'open' | 'rename' | 'import' }>(null);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const label = useCallback((p: Pair | string | undefined | null) => labelOf(p, lang), [lang]);

  const notify = useCallback((text: string, tone: Tone = 'info') => {
    const id = uid('n');
    setNotifications((prev) => [...prev.slice(-4), { id, text, tone }]);
    timers.current.set(
      id,
      setTimeout(
        () => {
          setNotifications((prev) => prev.filter((n) => n.id !== id));
          timers.current.delete(id);
        },
        tone === 'err' ? 7000 : 3800
      )
    );
  }, []);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // ---------------------------------------------------------------- catalogue & library
  const loadCatalog = useCallback(async () => {
    setCatalogError(null);
    try {
      const [c, h] = await Promise.all([api.catalog(), api.health()]);
      setCatalog(c);
      setHealth(h);
    } catch (e) {
      setCatalogError(errorText(e));
    }
  }, []);

  const loadLibrary = useCallback(async () => {
    try {
      const [pals, forms, favs] = await Promise.all([
        api.library<PaletteSpec>('palettes'),
        api.library<SavedFormula>('formulas'),
        api.library<SavedFractal>('favorites')
      ]);
      setCustomPalettes(pals.map((p) => ({ ...p, custom: true })));
      setFormulas(forms);
      setSavedFractals(favs);
    } catch {
      /* library is optional; errors surface on write */
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void loadLibrary();
  }, [loadCatalog, loadLibrary]);

  const spec = useCallback(
    (fid: FractalId): FractalSpec | undefined => catalog?.fractals.find((f) => f.id === fid),
    [catalog]
  );

  // ---------------------------------------------------------------- params / colour with history
  const params = history.cur.params;
  const color = history.cur.color;

  const commit = useCallback((next: (s: Snapshot) => Snapshot, record: boolean) => {
    setHistory((prev) => {
      const raw = next(prev.cur);
      // a centre set without its decimal (deep-zoom) strings invalidates them
      const cur = raw.params === prev.cur.params ? raw : { ...raw, params: reconcileHp(raw.params) };
      if (cur.params === prev.cur.params && cur.color === prev.cur.color) return prev;
      if (!record) return { ...prev, cur };
      return { cur, past: [...prev.past, prev.cur].slice(-80), future: [] };
    });
    setProject((p) => (p.dirty ? p : { ...p, dirty: true }));
  }, []);

  const setParams = useCallback(
    (patch: Partial<FractalParams> | ((p: FractalParams) => FractalParams), record = true) =>
      commit(
        (s) => ({ ...s, params: typeof patch === 'function' ? patch(s.params) : { ...s.params, ...patch } }),
        record
      ),
    [commit]
  );
  const setColor = useCallback(
    (patch: Partial<ColorParams> | ((c: ColorParams) => ColorParams), record = true) =>
      commit((s) => ({ ...s, color: typeof patch === 'function' ? patch(s.color) : { ...s.color, ...patch } }), record),
    [commit]
  );
  /** Record the current state as a history checkpoint (e.g. at the end of a drag). */
  const checkpoint = useCallback(() => {
    setHistory((prev) => {
      const last = prev.past.length ? prev.past[prev.past.length - 1] : undefined;
      if (last?.params === prev.cur.params && last.color === prev.cur.color) return prev;
      return { ...prev, past: [...prev.past, prev.cur].slice(-80), future: [] };
    });
  }, []);
  const loadState = useCallback(
    (p: Partial<FractalParams>, c?: Partial<ColorParams>) =>
      commit(
        (s) => ({
          params: sanitizeParams({ ...s.params, ...p }),
          color: c ? sanitizeColor({ ...s.color, ...c }) : s.color
        }),
        true
      ),
    [commit]
  );
  const undo = useCallback(() => {
    setHistory((prev) => {
      if (!prev.past.length) return prev;
      const past = [...prev.past];
      const previous = past.pop();
      if (!previous) return prev;
      return { cur: previous, past, future: [prev.cur, ...prev.future].slice(0, 80) };
    });
  }, []);
  const redo = useCallback(() => {
    setHistory((prev) => {
      if (!prev.future.length) return prev;
      const [next, ...rest] = prev.future;
      return { cur: next, past: [...prev.past, prev.cur].slice(-80), future: rest };
    });
  }, []);

  const selectFractal = useCallback(
    (fid: FractalId) => {
      const s = spec(fid);
      if (!s) return;
      setParams((p) => ({
        ...paramsForFamily(s, p),
        formula: p.formula,
        formula_mode: p.formula_mode,
        formula_params: p.formula_params
      }));
    },
    [spec, setParams]
  );
  const resetView = useCallback(() => {
    const s = spec(params.fractal);
    if (!s) return;
    setParams((p) => ({
      ...p,
      center_x: s.view.center_x,
      center_y: s.view.center_y,
      span: s.view.span,
      rotation: s.view.rotation ?? 0
    }));
  }, [spec, params.fractal, setParams]);
  const resetParams = useCallback(() => {
    const s = spec(params.fractal);
    if (!s) return;
    setParams((p) =>
      paramsForFamily(s, {
        ...DEFAULT_PARAMS,
        formula: p.formula,
        formula_mode: p.formula_mode,
        formula_params: p.formula_params
      })
    );
    setColor(DEFAULT_COLOR);
  }, [spec, params.fractal, setParams, setColor]);

  // ---------------------------------------------------------------- palettes
  const palettes = useMemo<PaletteSpec[]>(
    () => [...(catalog?.palettes || []), ...customPalettes],
    [catalog, customPalettes]
  );
  const activeStops = useMemo<Stop[]>(() => {
    if (color.stops && color.stops.length >= 2) return color.stops;
    return (
      palettes.find((p) => p.id === color.palette)?.stops ||
      palettes[0]?.stops || [
        { pos: 0, color: '#000000' },
        { pos: 1, color: '#ffffff' }
      ]
    );
  }, [color.stops, color.palette, palettes]);

  const savePalette = useCallback(
    async (p: Omit<PaletteSpec, 'id'> & { id?: string }) => {
      try {
        const rec = await api.libraryPut<PaletteSpec>('palettes', p);
        setCustomPalettes((prev) => [{ ...rec, custom: true }, ...prev.filter((x) => x.id !== rec.id)]);
        notify(translate(lang, 'common.saved'), 'ok');
        return rec;
      } catch (e) {
        notify(errorText(e), 'err');
        return null;
      }
    },
    [lang, notify]
  );
  const deletePalette = useCallback(
    async (id: string) => {
      try {
        await api.libraryDelete('palettes', id);
        setCustomPalettes((prev) => prev.filter((x) => x.id !== id));
        if (color.palette === id) setColor({ palette: 'cosmic', stops: null });
      } catch (e) {
        notify(errorText(e), 'err');
      }
    },
    [color.palette, setColor, notify]
  );

  // ---------------------------------------------------------------- formulas (library)
  const saveFormula = useCallback(
    async (f: Omit<SavedFormula, 'id'> & { id?: string }) => {
      try {
        const rec = await api.libraryPut<SavedFormula>('formulas', { ...f, ts: Date.now() });
        setFormulas((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
        notify(translate(lang, 'common.saved'), 'ok');
        return rec;
      } catch (e) {
        notify(errorText(e), 'err');
        return null;
      }
    },
    [lang, notify]
  );
  const deleteFormula = useCallback(async (id: string) => {
    await api.libraryDelete('formulas', id).catch(() => undefined);
    setFormulas((prev) => prev.filter((x) => x.id !== id));
  }, []);

  // ---------------------------------------------------------------- gallery favourites (library)
  const saveFractal = useCallback(
    async (name?: string, extra?: Partial<SavedFractal>) => {
      try {
        const rec = await api.libraryPut<SavedFractal>('favorites', {
          name: name || project.name,
          params,
          color,
          ts: Date.now(),
          ...extra
        });
        setSavedFractals((prev) => [rec, ...prev.filter((x) => x.id !== rec.id)]);
        notify(translate(lang, 'common.saved'), 'ok');
        return rec;
      } catch (e) {
        notify(errorText(e), 'err');
        return null;
      }
    },
    [params, color, project.name, lang, notify]
  );
  const updateSavedFractal = useCallback(async (rec: SavedFractal) => {
    const out = await api.libraryPut<SavedFractal>('favorites', rec);
    setSavedFractals((prev) => prev.map((x) => (x.id === out.id ? out : x)));
  }, []);
  const deleteSavedFractal = useCallback(async (id: string) => {
    await api.libraryDelete('favorites', id).catch(() => undefined);
    setSavedFractals((prev) => prev.filter((x) => x.id !== id));
  }, []);

  // ---------------------------------------------------------------- project-scoped collections
  const markDirty = useCallback(() => setProject((p) => (p.dirty ? p : { ...p, dirty: true })), []);
  const addBookmark = useCallback(
    (name?: string) => {
      const b: Bookmark = {
        id: uid('bm'),
        name: name || `${translate(lang, 'nav.studio')} · ${new Date().toLocaleTimeString()}`,
        params,
        color,
        ts: Date.now()
      };
      setBookmarks((prev) => [b, ...prev].slice(0, 100));
      markDirty();
      return b;
    },
    [params, color, lang, markDirty]
  );
  const removeBookmark = useCallback(
    (id: string) => {
      setBookmarks((prev) => prev.filter((b) => b.id !== id));
      markDirty();
    },
    [markDirty]
  );
  const renameBookmark = useCallback(
    (id: string, name: string) => {
      setBookmarks((prev) => prev.map((b) => (b.id === id ? { ...b, name } : b)));
      markDirty();
    },
    [markDirty]
  );
  const saveExperiment = useCallback(
    (e: Omit<SavedExperiment, 'id' | 'ts'>) => {
      const rec: SavedExperiment = { ...e, id: uid('exp'), ts: Date.now() };
      setExperiments((prev) => [rec, ...prev].slice(0, 200));
      markDirty();
      return rec;
    },
    [markDirty]
  );
  const deleteExperiment = useCallback(
    (id: string) => {
      setExperiments((prev) => prev.filter((e) => e.id !== id));
      markDirty();
    },
    [markDirty]
  );
  const saveDiscovery = useCallback(
    (d: Omit<Discovery, 'id' | 'ts'>) => {
      const rec: Discovery = { ...d, id: uid('disc'), ts: Date.now() };
      setDiscoveries((prev) => [rec, ...prev].slice(0, 200));
      markDirty();
      return rec;
    },
    [markDirty]
  );
  const deleteDiscovery = useCallback(
    (id: string) => {
      setDiscoveries((prev) => prev.filter((e) => e.id !== id));
      markDirty();
    },
    [markDirty]
  );
  const setAnimation = useCallback(
    (patch: Partial<AnimationState> | ((a: AnimationState) => AnimationState)) => {
      setAnimationState((prev) => (typeof patch === 'function' ? patch(prev) : { ...prev, ...patch }));
      markDirty();
    },
    [markDirty]
  );
  const setStudio3d = useCallback(
    (patch: Record<string, unknown>) => {
      setStudio3dState((prev) => ({ ...prev, ...patch }));
      markDirty();
    },
    [markDirty]
  );
  const setSettings = useCallback(
    (patch: Partial<Settings>) => setSettingsState((prev) => ({ ...prev, ...patch })),
    []
  );
  const setNotes = useCallback((notes: string) => setProject((p) => ({ ...p, notes, dirty: true })), []);

  // ---------------------------------------------------------------- projects
  const buildProject = useCallback(
    (): ProjectFile => ({
      schema_version: 'fractalforge.project.v2',
      ...(project.id ? { id: project.id } : {}),
      name: project.name,
      fractal: params,
      color,
      bookmarks,
      formulas,
      palettes: customPalettes,
      experiments,
      discoveries,
      animation,
      studio3d,
      notes: project.notes
    }),
    [project, params, color, bookmarks, formulas, customPalettes, experiments, discoveries, animation, studio3d]
  );

  const applyProject = useCallback(
    async (p: ProjectFile) => {
      // The server normalises every project it returns (validate / import / open), so the
      // collections are always present here.
      setHistory({ cur: { params: sanitizeParams(p.fractal), color: sanitizeColor(p.color) }, past: [], future: [] });
      setBookmarks(p.bookmarks);
      setExperiments(p.experiments);
      setDiscoveries(p.discoveries as Discovery[]);
      setAnimationState({
        keyframes: p.animation.keyframes ?? [],
        duration: p.animation.duration || DEFAULT_ANIMATION.duration,
        fps: p.animation.fps || DEFAULT_ANIMATION.fps
      });
      setStudio3dState(p.studio3d);
      setProject({ id: p.id ?? null, name: p.name, modified: p.modified ?? null, dirty: false, notes: p.notes });
      // bring project palettes / formulas into the library so they are usable everywhere
      const knownPal = new Set(customPalettes.map((x) => x.id));
      for (const pal of p.palettes)
        if (!knownPal.has(pal.id)) await api.libraryPut('palettes', pal).catch(() => undefined);
      const knownF = new Set(formulas.map((x) => x.id));
      for (const f of p.formulas) if (!knownF.has(f.id)) await api.libraryPut('formulas', f).catch(() => undefined);
      void loadLibrary();
    },
    [customPalettes, formulas, loadLibrary]
  );

  const newProject = useCallback(
    (name?: string) => {
      setHistory({ cur: { params: { ...DEFAULT_PARAMS }, color: { ...DEFAULT_COLOR } }, past: [], future: [] });
      setBookmarks([]);
      setExperiments([]);
      setDiscoveries([]);
      setAnimationState(DEFAULT_ANIMATION);
      setStudio3dState({});
      setProject({
        id: null,
        name: name || translate(lang, 'common.untitled'),
        modified: null,
        dirty: true,
        notes: ''
      });
      setProjectDialog(null);
      notify(translate(lang, 'projects.created'), 'ok');
    },
    [lang, notify]
  );

  const saveProject = useCallback(
    async (asCopy = false) => {
      const built = buildProject();
      const file: ProjectFile = asCopy
        ? { ...built, id: undefined, name: `${built.name} · ${translate(lang, 'common.copy')}` }
        : built;
      try {
        const saved = await api.saveProject(file);
        setProject((p) => ({
          ...p,
          id: saved.id ?? null,
          name: saved.name,
          modified: saved.modified ?? Date.now() / 1000,
          dirty: false
        }));
        notify(translate(lang, 'projects.saved'), 'ok');
        return saved;
      } catch (e) {
        notify(errorText(e), 'err');
        return null;
      }
    },
    [buildProject, lang, notify]
  );

  const openProject = useCallback(
    async (id: string) => {
      try {
        const p = await api.project(id);
        await applyProject(p);
        setProjectDialog(null);
        notify(translate(lang, 'projects.opened'), 'ok');
      } catch (e) {
        notify(errorText(e), 'err');
      }
    },
    [applyProject, lang, notify]
  );

  const importProjectFile = useCallback(
    async (file: File) => {
      try {
        const p = await api.importProject(file);
        await applyProject(p);
        setProjectDialog(null);
        notify(translate(lang, 'projects.imported'), 'ok');
        return true;
      } catch (e) {
        notify(errorText(e), 'err');
        return false;
      }
    },
    [applyProject, lang, notify]
  );

  /** Download the current project as a normalised, versioned JSON file. */
  const downloadProjectFile = useCallback(async () => {
    try {
      const normalized = await api.validateProject(JSON.stringify(buildProject()));
      const safe = (normalized.name || 'project').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60);
      downloadBlob(
        new Blob([JSON.stringify(normalized, null, 2)], { type: 'application/json' }),
        `${safe}.fractalforge.json`
      );
    } catch (e) {
      notify(errorText(e), 'err');
    }
  }, [buildProject, notify]);

  const renameProject = useCallback((name: string) => setProject((p) => ({ ...p, name, dirty: true })), []);

  // ---------------------------------------------------------------- status & dialogs
  const setStatus = useCallback((patch: Partial<Status>) => setStatusState((prev) => ({ ...prev, ...patch })), []);
  const askConfirm = useCallback((opts: ConfirmOptions) => setConfirmState(opts), []);
  const closeConfirm = useCallback(() => setConfirmState(null), []);
  const openExport = useCallback(() => setExportOpen(true), []);
  const closeExport = useCallback(() => setExportOpen(false), []);

  // ---------------------------------------------------------------- persistence
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            lang,
            theme,
            accent,
            settings,
            params,
            color,
            project,
            bookmarks,
            experiments,
            discoveries,
            animation,
            studio3d
          })
        );
      } catch {
        /* storage full: the server autosave still keeps the project */
      }
    }, 400);
    return () => clearTimeout(id);
  }, [lang, theme, accent, settings, params, color, project, bookmarks, experiments, discoveries, animation, studio3d]);

  const projectRef = useRef(buildProject);
  projectRef.current = buildProject;
  useEffect(() => {
    if (!settings.autosave || !project.dirty) return undefined;
    const id = setTimeout(() => {
      api.autosave(projectRef.current()).catch(() => undefined);
    }, 4000);
    return () => clearTimeout(id);
  }, [settings.autosave, project.dirty, params, color, bookmarks, experiments, discoveries, animation, studio3d]);

  // first start without local state: try the server autosave slot
  useEffect(() => {
    if (saved.params) return;
    api
      .loadAutosave()
      .then((p) => {
        if (p) {
          void applyProject(p);
          notify(translate(lang, 'projects.autosaveRestored'), 'info');
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const accentRgb = useMemo(() => hexToRgb(accent).join(' '), [accent]);

  return {
    lang,
    setLang,
    t,
    label,
    theme,
    setTheme,
    accent,
    setAccent,
    accentRgb,
    settings,
    setSettings,
    catalog,
    health,
    catalogError,
    loadCatalog,
    spec,
    params,
    color,
    setParams,
    setColor,
    checkpoint,
    loadState,
    undo,
    redo,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    historyDepth: history.past.length,
    selectFractal,
    resetView,
    resetParams,
    palettes,
    customPalettes,
    activeStops,
    savePalette,
    deletePalette,
    formulas,
    saveFormula,
    deleteFormula,
    savedFractals,
    saveFractal,
    updateSavedFractal,
    deleteSavedFractal,
    bookmarks,
    addBookmark,
    removeBookmark,
    renameBookmark,
    experiments,
    saveExperiment,
    deleteExperiment,
    discoveries,
    saveDiscovery,
    deleteDiscovery,
    animation,
    setAnimation,
    studio3d,
    setStudio3d,
    project,
    setNotes,
    buildProject,
    newProject,
    saveProject,
    openProject,
    importProjectFile,
    renameProject,
    downloadProjectFile,
    applyProject,
    projectDialog,
    setProjectDialog,
    exportOpen,
    openExport,
    closeExport,
    status,
    setStatus,
    notifications,
    notify,
    confirmState,
    askConfirm,
    closeConfirm
  };
}

export type FFStore = ReturnType<typeof useFFState>;
export const FFContext = createContext<FFStore | null>(null);

export function useFF(): FFStore {
  const ctx = useContext(FFContext);
  if (!ctx) throw new Error('useFF must be used inside FFProvider');
  return ctx;
}

/** Full render request for the current state. */
export function renderRequest(
  p: FractalParams,
  c: ColorParams,
  width: number,
  height: number,
  supersample = 1
): RenderRequest {
  return { ...p, ...c, stops: c.stops && c.stops.length >= 2 ? c.stops : null, width, height, supersample };
}
