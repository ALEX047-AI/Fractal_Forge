/**
 * Formula Lab: write an iteration formula z → f(z, c), validate it on the server
 * (debounced, with error position), inspect the analysis and preview it with an
 * interactive server-rendered viewport.
 *
 * All maths happens on the server: the formula is parsed into a syntax tree and
 * evaluated there (backend/formula) — by a Numba kernel generated from the tree,
 * or by the NumPy interpreter as a fallback; the status line shows which engine
 * ran and how long it took. The browser never evaluates user input.
 * The preview keeps the last valid formula while the current text has an error.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CircleAlert,
  CircleCheck,
  Cpu,
  Crosshair,
  ExternalLink,
  Loader2,
  Save,
  ShieldCheck,
  Sigma
} from 'lucide-react';
import { ApiError, api, isAbort, errorText } from '../api/client';
import type { FormulaAnalysis, FormulaExample, FractalParams, RenderStats, SavedFormula } from '../api/types';
import FractalCanvas from '../components/FractalCanvas';
import FormulaEditor, { MAX_FORMULA_LENGTH } from '../components/formula/FormulaEditor';
import {
  AnalysisView,
  FormulaLibrary,
  FormulaReference,
  ParamsEditor,
  type FormulaParamMap
} from '../components/formula/FormulaPanels';
import {
  FALLBACK_RESERVED,
  MAX_PARAMS,
  engineLabel,
  paramNameError,
  suggestView
} from '../components/formula/formulaText';
import { Button, Chip, EmptyState, Field, NumberInput, SectionTitle, Select, Tabs } from '../components/ui';
import { cn } from '../lib/cn';
import { DEFAULT_PARAMS } from '../lib/defaults';
import { useFF } from '../lib/store';
import { formatComplex, formatZoom, type ViewLike } from '../lib/view';

type Mode = 'mandelbrot' | 'julia';
type Tab = 'settings' | 'library' | 'reference';
interface Applied {
  formula: string;
  params: FormulaParamMap;
}
/** Engine fields that backend/formula adds to the render statistics (``stats.formula``). */
interface FormulaRunInfo {
  engine?: string;
  engine_reason?: string;
  compile_ms?: number;
}
interface LabStats {
  ms: number;
  inside: number;
  cached: boolean;
  engine: string | null;
  reason: string | null;
  compileMs: number | null;
}

const FALLBACK_FUNCTIONS = [
  'abs',
  'arg',
  'conj',
  'cos',
  'cosh',
  'exp',
  'im',
  'log',
  'pow',
  're',
  'recip',
  'sin',
  'sinh',
  'sqrt',
  'tan',
  'tanh'
];
const FALLBACK_CONSTANTS = ['i', 'pi', 'e'];
const FALLBACK_VARIABLES = ['z', 'c', 'pixel'];
const DEFAULT_JULIA_C: [number, number] = [-0.7, 0.27015];

/** Formula parameters from a saved formula or project; tolerant to malformed entries. */
function toParamMap(p: Record<string, unknown> | undefined | null): FormulaParamMap {
  const out: FormulaParamMap = {};
  for (const [k, v] of Object.entries(p || {})) {
    if (!Array.isArray(v) || !v.length) continue;
    const pair = v as unknown[];
    const re = Number(pair[0]);
    const im = Number(pair[1] ?? 0);
    if (Number.isFinite(re) && Number.isFinite(im)) out[k] = [re, im];
  }
  return out;
}

export default function FormulaLab() {
  const { t, label, params, catalog, formulas, saveFormula, deleteFormula, askConfirm, notify, loadState, color } =
    useFF();
  const navigate = useNavigate();
  const fromProject = params.fractal === 'formula';

  // ---------------------------------------------------------------- local lab state (independent of the project)
  const [formula, setFormula] = useState(params.formula || 'z^2 + c');
  const [mode, setMode] = useState<Mode>(params.formula_mode);
  const [fparams, setFparams] = useState<FormulaParamMap>(() => toParamMap(params.formula_params));
  const [cRe, setCRe] = useState(fromProject ? params.c_re : DEFAULT_JULIA_C[0]);
  const [cIm, setCIm] = useState(fromProject ? params.c_im : DEFAULT_JULIA_C[1]);
  const [maxIter, setMaxIter] = useState(fromProject ? params.max_iter : 250);
  const [escape, setEscape] = useState(fromProject ? params.escape_radius : 4);
  const [view, setView] = useState<ViewLike>(() =>
    fromProject
      ? { center_x: params.center_x, center_y: params.center_y, span: params.span, rotation: params.rotation }
      : suggestView(params.formula_mode)
  );
  const [name, setName] = useState('');
  const [exampleId, setExampleId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('settings');

  // ---------------------------------------------------------------- validation
  const [analysis, setAnalysis] = useState<FormulaAnalysis | null>(null);
  const [checking, setChecking] = useState(true);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [stats, setStats] = useState<LabStats | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const paramsKey = JSON.stringify(fparams);

  useEffect(() => {
    if (formula.length > MAX_FORMULA_LENGTH) {
      // the server rejects it at the schema level; report locally with the same wording
      setAnalysis({
        ok: false,
        error: t('flab.srv.tooLong', { n: MAX_FORMULA_LENGTH }),
        code: 'formula_too_long',
        position: MAX_FORMULA_LENGTH
      });
      setRequestError(null);
      setChecking(false);
      return undefined;
    }
    const ctrl = new AbortController();
    const snapshot: Applied = { formula, params: fparams };
    setChecking(true);
    const check = async () => {
      try {
        const res = await api.validateFormula(formula, fparams, ctrl.signal);
        setAnalysis(res);
        setRequestError(null);
        if (res.ok) setApplied(snapshot);
      } catch (e) {
        if (isAbort(e)) return;
        if (e instanceof ApiError && e.status === 422) {
          setAnalysis({
            ok: false,
            error: e.message,
            code: e.code ?? undefined,
            params: e.params,
            position: e.position
          });
          setRequestError(null);
        } else {
          setRequestError(errorText(e));
        }
      } finally {
        if (!ctrl.signal.aborted) setChecking(false);
      }
    };
    const timer = setTimeout(() => void check(), 280);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // `paramsKey` stands for `fparams`; `t` changes with the language, so the server analysis
    // (localised by Accept-Language) is fetched again after a language switch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formula, paramsKey, t]);

  const upToDate =
    !checking &&
    !requestError &&
    !!analysis?.ok &&
    !!applied &&
    applied.formula === formula &&
    JSON.stringify(applied.params) === paramsKey;
  const showingStale = !!applied && !checking && (!analysis?.ok || !!requestError);

  // ---------------------------------------------------------------- vocabulary
  const functions = catalog?.formula.functions.length ? catalog.formula.functions : FALLBACK_FUNCTIONS;
  const constants = catalog?.formula.constants.length ? catalog.formula.constants : FALLBACK_CONSTANTS;
  const variables = catalog?.formula.variables.length ? catalog.formula.variables : FALLBACK_VARIABLES;
  const reserved = useMemo(
    () => (catalog ? [...functions, ...constants, ...variables] : FALLBACK_RESERVED),
    [catalog, functions, constants, variables]
  );
  const maxIterLimit = catalog?.limits.max_iter ?? 5000;

  // ---------------------------------------------------------------- preview
  const previewParams = useMemo<FractalParams | null>(() => {
    if (!applied) return null;
    return {
      ...DEFAULT_PARAMS,
      fractal: 'formula',
      formula: applied.formula,
      formula_mode: mode,
      formula_params: applied.params,
      c_re: cRe,
      c_im: cIm,
      max_iter: maxIter,
      escape_radius: escape,
      center_x: view.center_x,
      center_y: view.center_y,
      span: view.span,
      rotation: view.rotation ?? 0
    };
  }, [applied, mode, cRe, cIm, maxIter, escape, view]);

  const onStats = useCallback((s: RenderStats | null, ms: number) => {
    const run = (s?.formula ?? {}) as FormulaRunInfo;
    setStats({
      ms: s?.compute_ms ?? ms,
      inside: (s?.inside_fraction ?? 0) * 100,
      cached: !!s?.cached,
      engine: run.engine ?? null,
      reason: run.engine_reason ?? null,
      compileMs: typeof run.compile_ms === 'number' ? run.compile_ms : null
    });
  }, []);

  // ---------------------------------------------------------------- actions
  const editFormula = (v: string) => {
    setFormula(v);
    setExampleId(null);
  };

  const examples = catalog?.formula.examples ?? null;

  const loadExample = (e: FormulaExample) => {
    setFormula(e.formula);
    setMode(e.mode);
    setFparams(toParamMap(e.params));
    if (e.c?.length) {
      setCRe(e.c[0]);
      setCIm(e.c[1] ?? 0);
    } else if (e.mode === 'julia') {
      setCRe(DEFAULT_JULIA_C[0]);
      setCIm(DEFAULT_JULIA_C[1]);
    }
    setEscape(e.escape_radius ?? 4);
    setView(suggestView(e.mode, e.id, e.view));
    setExampleId(e.id);
    setName(label(e.name));
    notify(t('flab.loaded', { name: label(e.name) }), 'info');
  };

  const loadSaved = (f: SavedFormula) => {
    setFormula(f.formula);
    setMode(f.mode);
    setFparams(toParamMap(f.params));
    if (f.c?.length) {
      setCRe(f.c[0]);
      setCIm(f.c[1] ?? 0);
    }
    if (f.escape_radius) setEscape(f.escape_radius);
    setView(suggestView(f.mode));
    setExampleId(null);
    setName(f.name);
    notify(t('flab.loaded', { name: f.name }), 'info');
  };

  const removeSaved = (f: SavedFormula) =>
    askConfirm({
      title: t('flab.deleteTitle', { name: f.name }),
      message: t('common.deleteConfirm'),
      confirmLabel: t('common.delete'),
      danger: true,
      onConfirm: () => {
        void deleteFormula(f.id).then(() => notify(t('flab.deleted'), 'info'));
      }
    });

  const trimmedName = name.trim();
  const save = async () => {
    if (!upToDate || !trimmedName) return;
    const existing = formulas.find((f) => f.name === trimmedName);
    await saveFormula({
      ...(existing ? { id: existing.id } : {}),
      name: trimmedName,
      formula,
      mode,
      params: fparams,
      c: [cRe, cIm],
      escape_radius: escape
    });
  };

  const openInStudio = () => {
    if (!upToDate) return;
    loadState({
      fractal: 'formula',
      formula: applied.formula,
      formula_mode: mode,
      formula_params: applied.params,
      c_re: cRe,
      c_im: cIm,
      max_iter: maxIter,
      escape_radius: escape,
      center_x: view.center_x,
      center_y: view.center_y,
      span: view.span,
      rotation: view.rotation ?? 0
    });
    notify(t('flab.openedInStudio'), 'ok');
    void navigate('/studio');
  };

  const resetView = () =>
    setView(suggestView(mode, exampleId ?? undefined, examples?.find((x) => x.id === exampleId)?.view));

  const insertText = (text: string, caretBack = 0) => {
    const el = textareaRef.current;
    const s = el ? el.selectionStart : formula.length;
    const e = el ? el.selectionEnd : formula.length;
    const next = formula.slice(0, s) + text + formula.slice(e);
    editFormula(next);
    const caret = s + text.length - caretBack;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  };

  const addParam = (n: string) => {
    if (paramNameError(n, Object.keys(fparams), reserved)) return;
    setFparams((p) => ({ ...p, [n]: [0, 0] }));
    setTab('settings');
  };

  // ---------------------------------------------------------------- render
  const saveTitle = !upToDate
    ? t('flab.saveDisabledInvalid')
    : !trimmedName
      ? t('flab.saveDisabledName')
      : t('flab.saveHint');
  const statusChip = checking ? (
    <Chip tone="cyan">
      <Loader2 size={10} className="animate-spin" /> {t('flab.status.checking')}
    </Chip>
  ) : requestError ? (
    <Chip tone="err">
      <CircleAlert size={10} /> {t('flab.status.offline')}
    </Chip>
  ) : analysis?.ok ? (
    <Chip tone="ok">
      <CircleCheck size={10} /> {t('flab.status.valid')}
    </Chip>
  ) : analysis ? (
    <Chip tone="err">
      <CircleAlert size={10} /> {t('flab.status.invalid')}
    </Chip>
  ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* toolbar */}
      <div className="ff-scroll flex h-9 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-ff-line bg-ff-panel px-2">
        <Sigma size={13} className="shrink-0 text-ff-accent" aria-hidden />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          placeholder={t('flab.namePlaceholder')}
          aria-label={t('flab.name')}
          className="h-6 w-[170px] shrink-0 rounded-[3px] border border-ff-line bg-ff-bg px-1.5 text-[11.5px] text-ff-ink placeholder:text-ff-mute focus:border-ff-accent/70 focus:outline-none"
        />
        <Button
          size="xs"
          icon={Save}
          disabled={!upToDate || !trimmedName}
          title={saveTitle}
          onClick={() => void save()}
        >
          {t('flab.save')}
        </Button>
        <Button
          size="xs"
          variant="primary"
          icon={ExternalLink}
          disabled={!upToDate}
          title={
            upToDate ? t('flab.openStudioHint') : checking ? t('flab.status.checking') : t('flab.openStudioDisabled')
          }
          onClick={openInStudio}
        >
          {t('flab.openStudio')}
        </Button>
        <Button size="xs" variant="ghost" icon={Crosshair} title={t('flab.resetViewHint')} onClick={resetView}>
          {t('flab.resetView')}
        </Button>
        <div className="ml-auto flex shrink-0 items-center gap-2 pl-2">
          {statusChip}
          {stats && applied && engineLabel(stats.engine) ? (
            <Chip
              tone={stats.engine === 'numba' ? 'ok' : 'neutral'}
              title={
                stats.engine === 'numba'
                  ? t('flab.engineJitHint')
                  : stats.reason
                    ? t('flab.engineFallbackHint', { reason: stats.reason })
                    : t('flab.engineNumpyHint')
              }
            >
              <Cpu size={10} /> {engineLabel(stats.engine)}
            </Chip>
          ) : null}
          {stats && applied ? (
            <span className="hidden font-mono text-[10px] text-ff-mute md:inline" data-testid="formula-stats">
              {stats.cached
                ? t('flab.statsCached')
                : t('flab.stats', { ms: Math.round(stats.ms), inside: stats.inside.toFixed(1) }) +
                  (stats.compileMs !== null ? t('flab.statsCompile', { ms: Math.round(stats.compileMs) }) : '')}
            </span>
          ) : null}
          <span
            className="hidden items-center gap-1 font-mono text-[10px] text-ff-mute lg:flex"
            title={t('flab.sandboxHint')}
          >
            <ShieldCheck size={11} className="text-ff-ok" /> {t('flab.sandbox')}
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        {/* preview */}
        <div className="flex h-[58vh] min-h-[300px] min-w-0 flex-col lg:h-auto lg:flex-1">
          <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-b border-ff-line bg-ff-panel px-2.5">
            <span className="text-[10px] uppercase tracking-[0.08em] text-ff-mute">{t('flab.preview')}</span>
            <span className="truncate font-mono text-[10px] text-ff-mute">
              {mode === 'julia' ? `c = ${formatComplex(cRe, cIm, 5)}` : 'z₀ = 0'} ·{' '}
              {formatComplex(view.center_x, view.center_y, 6)} · {formatZoom(view.span)}
            </span>
          </div>
          <div className="relative min-h-0 flex-1 bg-ff-bg">
            {previewParams ? (
              <FractalCanvas params={previewParams} color={color} onView={(v) => setView(v)} onStats={onStats} />
            ) : (
              <div className="flex h-full items-center justify-center">
                {checking ? (
                  <Loader2 size={18} className="animate-spin text-ff-mute" />
                ) : (
                  <EmptyState
                    icon={Sigma}
                    title={t('flab.noPreview')}
                    description={analysis?.error ? undefined : t('flab.previewHint')}
                  />
                )}
              </div>
            )}
            {showingStale ? (
              <div className="pointer-events-none absolute bottom-2 left-2 rounded-[3px] border border-ff-warn/50 bg-ff-panel/90 px-2 py-1 text-[10.5px] text-ff-warn">
                {t('flab.status.stale')}: <span className="font-mono">{applied.formula}</span>
              </div>
            ) : null}
          </div>
          <div className="flex h-6 shrink-0 items-center border-t border-ff-line bg-ff-panel px-2.5 text-[10px] text-ff-mute">
            {t('flab.previewHint')}
          </div>
        </div>

        {/* inspector */}
        <aside className="ff-scroll flex shrink-0 flex-col border-t border-ff-line bg-ff-panel lg:w-[330px] lg:overflow-y-auto lg:border-l lg:border-t-0">
          <section className="border-b border-ff-line px-2.5 py-2.5">
            <FormulaEditor
              value={formula}
              onChange={editFormula}
              analysis={analysis}
              checking={checking}
              requestError={requestError}
              vocab={{ functions, constants, variables, params: Object.keys(fparams) }}
              textareaRef={textareaRef}
              onAddParam={addParam}
              canAddParam={(n) => !paramNameError(n, Object.keys(fparams), reserved)}
            />
          </section>
          <section className="border-b border-ff-line px-2.5 py-2.5">
            <SectionTitle>{t('flab.analysis')}</SectionTitle>
            <AnalysisView analysis={analysis} />
          </section>

          <div className="px-1 pt-1">
            <Tabs<Tab>
              value={tab}
              onChange={setTab}
              items={[
                { value: 'settings', label: t('flab.tab.settings') },
                { value: 'library', label: t('flab.tab.library') },
                { value: 'reference', label: t('flab.tab.reference') }
              ]}
            />
          </div>
          <div className="px-2.5 py-2.5">
            {tab === 'settings' ? (
              <div className="space-y-2.5">
                <Field label={t('flab.mode')}>
                  <Select<Mode>
                    value={mode}
                    onChange={setMode}
                    options={[
                      { value: 'mandelbrot', label: t('flab.mode.mandelbrot') },
                      { value: 'julia', label: t('flab.mode.julia') }
                    ]}
                  />
                </Field>
                {mode === 'julia' ? (
                  <Field label={t('flab.cParam')}>
                    <div className="grid grid-cols-2 gap-1.5">
                      <NumberInput value={cRe} step={0.01} min={-1000} max={1000} onChange={setCRe} ariaLabel="Re c" />
                      <NumberInput value={cIm} step={0.01} min={-1000} max={1000} onChange={setCIm} ariaLabel="Im c" />
                    </div>
                  </Field>
                ) : null}
                <div className="grid grid-cols-2 gap-1.5">
                  <Field label={t('flab.maxIter')} hint={`≤ ${maxIterLimit}`}>
                    <NumberInput
                      value={maxIter}
                      integer
                      min={1}
                      max={maxIterLimit}
                      step={50}
                      onChange={setMaxIter}
                      ariaLabel={t('flab.maxIter')}
                    />
                  </Field>
                  <Field label={t('flab.escape')}>
                    <NumberInput
                      value={escape}
                      min={2}
                      max={1e6}
                      step={1}
                      onChange={setEscape}
                      ariaLabel={t('flab.escape')}
                    />
                  </Field>
                </div>
                <p className="text-[10px] text-ff-mute">{t('flab.escapeHint')}</p>
                <div className="border-t border-ff-line pt-2.5">
                  <SectionTitle
                    right={
                      <span className="font-mono text-[10px] text-ff-mute">
                        {Object.keys(fparams).length}/{MAX_PARAMS}
                      </span>
                    }
                  >
                    {t('flab.params')}
                  </SectionTitle>
                  <ParamsEditor
                    params={fparams}
                    onChange={setFparams}
                    reserved={reserved}
                    unused={analysis?.ok ? analysis.unused_params || [] : []}
                  />
                </div>
              </div>
            ) : tab === 'library' ? (
              <FormulaLibrary
                examples={examples}
                saved={formulas}
                onExample={loadExample}
                onSaved={loadSaved}
                onDelete={removeSaved}
                activeExample={exampleId}
              />
            ) : (
              <FormulaReference
                functions={functions}
                constants={constants}
                variables={variables}
                onInsert={insertText}
              />
            )}
          </div>
          <p className={cn('mt-auto border-t border-ff-line px-2.5 py-2 text-[10px] leading-relaxed text-ff-mute')}>
            <ShieldCheck size={11} className="mr-1 inline text-ff-ok" aria-hidden />
            {t('flab.ref.safe')}
          </p>
        </aside>
      </div>
    </div>
  );
}
