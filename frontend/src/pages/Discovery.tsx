/**
 * Fractal Discovery: reproducible parameter search (random / evolution) ranked by
 * measurable image criteria computed on the backend. Found structures are
 * candidates for further study, not proofs of new mathematical objects.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  ArrowUpWideNarrow,
  Compass,
  Dices,
  FileJson,
  FileSpreadsheet,
  GitCompare,
  HelpCircle,
  Play,
  Trash2
} from 'lucide-react';
import { api, downloadBlob, downloadCsv } from '../api/client';
import type { DiscoveryCandidate, DiscoveryResult, FractalId, FractalParams } from '../api/types';
import { CandidateCard, ComparePanel, MetricsHelp, SpaceEditor, StrategyChip } from '../components/discovery/parts';
import {
  COMPARE_MAX,
  SORT_KEYS,
  WEIGHT_KEYS,
  candidateCsvRows,
  evaluationsToBest,
  freshSeed,
  rowError,
  sortCandidates,
  spacePayload,
  spaceRows,
  toggleCompare,
  type SortKey,
  type SpaceRow,
  type WeightKey
} from '../components/discovery/lib';
import { LineChart, SERIES_COLORS } from '../components/research/charts';
import { slug, stamp, stripImages } from '../components/research/lib';
import { ConfigSection, Hint, JobBar } from '../components/research/parts';
import { useJob } from '../components/research/useJob';
import { Button, EmptyState, Field, IconButton, NumberInput, Note, Select, Slider, Tabs, cn } from '../components/ui';
import { DEFAULT_PARAMS, paramsForFamily } from '../lib/defaults';
import { useFF } from '../lib/store';

type Strategy = 'random' | 'evolution';
interface RunRec {
  strategy: Strategy;
  body: Record<string, unknown>;
  result: DiscoveryResult;
}

const SIZES = [64, 96, 128, 160, 192, 256];

export default function Discovery() {
  const {
    t,
    lang,
    label,
    catalog,
    spec,
    color,
    loadState,
    discoveries,
    saveDiscovery,
    deleteDiscovery,
    askConfirm,
    notify
  } = useFF();
  const navigate = useNavigate();
  const families = useMemo(() => Object.keys(catalog?.discovery.spaces || {}) as FractalId[], [catalog]);
  const [fid, setFid] = useState<FractalId>('julia');
  const fam = spec(fid);
  const [maxIter, setMaxIter] = useState(200);
  const [view, setView] = useState({ center_x: 0, center_y: 0, span: 3.2 });
  const [rows, setRows] = useState<SpaceRow[]>([]);
  const [strategy, setStrategy] = useState<Strategy>('evolution');
  const [budget, setBudget] = useState(200);
  const [seed, setSeed] = useState(42);
  const [weights, setWeights] = useState<Record<WeightKey, number>>({
    entropy: 1,
    edge_density: 1,
    complexity: 1,
    diversity: 1,
    dimension: 0.5
  });
  const [size, setSize] = useState(128);
  const [keep, setKeep] = useState(24);
  const [runs, setRuns] = useState<RunRec[]>([]);
  const [active, setActive] = useState(0);
  const [phase, setPhase] = useState<Strategy | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('score');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  const [pane, setPane] = useState<'candidates' | 'saved'>('candidates');
  const [help, setHelp] = useState(false);
  const [cmp, setCmp] = useState<number[]>([]);
  const job = useJob<DiscoveryResult>();

  const catalogWeights = catalog?.discovery.weights;
  const resetWeights = useCallback(() => {
    if (!catalogWeights) return;
    setWeights((prev) => {
      const next = { ...prev };
      for (const k of WEIGHT_KEYS) if (typeof catalogWeights[k] === 'number') next[k] = catalogWeights[k];
      return next;
    });
  }, [catalogWeights]);
  useEffect(resetWeights, [resetWeights]);

  useEffect(() => {
    if (families.length && !families.includes(fid)) setFid(families.includes('julia') ? 'julia' : families[0]);
  }, [families, fid]);

  const resetFamily = useCallback(() => {
    setRows(spaceRows(catalog?.discovery.spaces[fid]));
    const s = spec(fid);
    if (s) {
      setView({ center_x: s.view.center_x, center_y: s.view.center_y, span: s.view.span });
      const it = s.params.find((p) => p.key === 'max_iter');
      setMaxIter(typeof it?.default === 'number' ? Math.min(it.default, 400) : 200);
    }
  }, [catalog, fid, spec]);
  useEffect(resetFamily, [resetFamily]);

  const space = spacePayload(rows);
  const spaceKeys = Object.keys(space);
  const rowsInvalid = rows.some((r) => r.enabled && rowError(r));
  const configError = !spaceKeys.length
    ? t('discovery.err.emptySpace')
    : rowsInvalid
      ? t('discovery.err.space')
      : !(view.span > 0)
        ? t('discovery.err.span')
        : null;

  const buildBody = (strat: Strategy): Record<string, unknown> => {
    const base: FractalParams = fam ? paramsForFamily(fam) : { ...DEFAULT_PARAMS, fractal: fid };
    return {
      base: { ...base, max_iter: maxIter, center_x: view.center_x, center_y: view.center_y, span: view.span },
      space,
      strategy: strat,
      budget,
      seed,
      weights,
      size,
      keep,
      color: { ...color }
    };
  };

  const runOne = async (strat: Strategy): Promise<RunRec | null> => {
    const body = buildBody(strat);
    const final = await job.run(() => api.discoveryJob(body));
    if (final?.status === 'completed' && final.result) return { strategy: strat, body, result: final.result };
    return null;
  };
  const start = async () => {
    setPhase(null);
    const r = await runOne(strategy);
    if (r) {
      setRuns([r]);
      setActive(0);
      setPane('candidates');
    }
  };
  const compareStrategies = async () => {
    setPhase('random');
    const r1 = await runOne('random');
    if (!r1) {
      setPhase(null);
      return;
    }
    setRuns([r1]);
    setActive(0);
    setPhase('evolution');
    const r2 = await runOne('evolution');
    setPhase(null);
    if (r2) {
      setRuns([r1, r2]);
      setActive(1);
      setPane('candidates');
    }
  };

  const cur = runs[Math.min(active, runs.length - 1)] as RunRec | undefined;
  const curKeys = cur ? Object.keys(cur.body.space as Record<string, unknown>) : [];
  const sorted = useMemo(
    () => (cur ? sortCandidates(cur.result.candidates, sortKey, sortDir) : []),
    [cur, sortKey, sortDir]
  );
  // the comparison selection refers to ranks of the run shown, so it is reset when the run changes
  useEffect(() => setCmp([]), [cur]);
  const cmpList = useMemo(
    () =>
      cur
        ? cmp.map((r) => cur.result.candidates.find((c) => c.rank === r)).filter((c): c is DiscoveryCandidate => !!c)
        : [],
    [cur, cmp]
  );
  const savedKeys = useMemo(() => new Set(discoveries.map((d) => JSON.stringify(d.params))), [discoveries]);

  const famName = (id: string) => label(spec(id as FractalId)?.name) || id;
  const open = (params: Partial<FractalParams>) => {
    loadState(params);
    notify(t('discovery.opened'), 'ok');
    void navigate('/studio');
  };
  const save = (c: DiscoveryCandidate, run: RunRec) => {
    saveDiscovery({
      name: `${famName(String(c.params.fractal))} · ${t(`discovery.strategy.${run.strategy}`)} #${c.rank} · ${c.metrics.score.toFixed(3)}`,
      params: c.params,
      metrics: { ...c.metrics } as unknown as Record<string, number | null>,
      thumbnail: c.thumbnail,
      config: { ...run.result.config, request: run.body, rank: c.rank, evaluation: c.index }
    });
    notify(t('discovery.savedOk'), 'ok');
  };

  const baseName = cur
    ? `discovery_${slug(String((cur.body.base as Record<string, unknown>).fractal))}_${cur.strategy}_seed${String(cur.body.seed)}`
    : 'discovery';
  const exportCsv = async () => {
    if (!cur) return;
    try {
      await downloadCsv(candidateCsvRows(sorted, curKeys), `${baseName}_${stamp()}.csv`, {
        config: cur.result.config,
        evaluations: cur.result.evaluations,
        best_score: cur.result.best_score,
        disclaimer: cur.result.disclaimer
      });
    } catch (e) {
      notify((e as Error).message, 'err');
    }
  };
  const exportJson = () => {
    if (!cur) return;
    const data = {
      schema: 'fractalforge.discovery-run.v1',
      request: cur.body,
      config: cur.result.config,
      evaluations: cur.result.evaluations,
      best_score: cur.result.best_score,
      elapsed_ms: cur.result.elapsed_ms,
      history: cur.result.history,
      disclaimer: cur.result.disclaimer,
      candidates: stripImages(cur.result.candidates)
    };
    downloadBlob(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
      `${baseName}_${stamp()}.json`
    );
  };

  const running = job.running;

  // ------------------------------------------------------------------ configuration panel
  const config = (
    <>
      <ConfigSection title={t('discovery.cfg.family')}>
        <Field label={t('common.family')}>
          <Select
            value={fid}
            onChange={(v) => setFid(v)}
            ariaLabel={t('common.family')}
            options={families.map((f) => ({ value: f, label: famName(f) }))}
          />
        </Field>
        <div className="grid grid-cols-2 gap-1.5">
          <Field label={t('discovery.maxIter')} hint="1–20000">
            <NumberInput
              value={maxIter}
              onChange={setMaxIter}
              min={1}
              max={20000}
              integer
              step={10}
              ariaLabel={t('discovery.maxIter')}
            />
          </Field>
          <Field label="span">
            <NumberInput
              value={view.span}
              onChange={(v) => setView({ ...view, span: v })}
              min={1e-12}
              step={0.1}
              ariaLabel="span"
            />
          </Field>
          <Field label="center x">
            <NumberInput
              value={view.center_x}
              onChange={(v) => setView({ ...view, center_x: v })}
              step={0.05}
              ariaLabel="center x"
            />
          </Field>
          <Field label="center y">
            <NumberInput
              value={view.center_y}
              onChange={(v) => setView({ ...view, center_y: v })}
              step={0.05}
              ariaLabel="center y"
            />
          </Field>
        </div>
        <Hint>{t('discovery.baseHelp')}</Hint>
        <SpaceEditor rows={rows} onChange={setRows} onReset={resetFamily} />
      </ConfigSection>
      <ConfigSection title={t('discovery.cfg.search')}>
        <Field label={t('discovery.strategy')}>
          <Select
            value={strategy}
            onChange={setStrategy}
            ariaLabel={t('discovery.strategy')}
            options={[
              { value: 'evolution', label: t('discovery.strategy.evolution') },
              { value: 'random', label: t('discovery.strategy.random') }
            ]}
          />
        </Field>
        <Hint>{t(`discovery.strategy.${strategy}.help`)}</Hint>
        <div className="grid grid-cols-2 gap-1.5">
          <Field label={t('discovery.budget')} hint="4–3000">
            <NumberInput
              value={budget}
              onChange={setBudget}
              min={4}
              max={3000}
              integer
              step={10}
              ariaLabel={t('discovery.budget')}
            />
          </Field>
          <Field label={t('discovery.keep')} hint="1–60">
            <NumberInput value={keep} onChange={setKeep} min={1} max={60} integer ariaLabel={t('discovery.keep')} />
          </Field>
        </div>
        <Field label={t('common.seed')} hint="0 – 2³¹−1">
          <div className="flex gap-1">
            <NumberInput
              value={seed}
              onChange={setSeed}
              min={0}
              max={2147483647}
              integer
              ariaLabel={t('common.seed')}
            />
            <IconButton icon={Dices} label={t('discovery.newSeed')} onClick={() => setSeed(freshSeed())} />
          </div>
        </Field>
        <Hint>{t('discovery.seedHelp')}</Hint>
        <Field label={t('discovery.size')}>
          <Select
            value={String(size)}
            onChange={(v) => setSize(Number(v))}
            ariaLabel={t('discovery.size')}
            options={SIZES.map((s) => ({ value: String(s), label: `${s} × ${Math.max(32, Math.floor((s * 3) / 4))}` }))}
          />
        </Field>
      </ConfigSection>
      <ConfigSection
        title={t('discovery.cfg.weights')}
        right={
          <Button size="xs" variant="ghost" onClick={resetWeights} disabled={!catalogWeights}>
            {t('common.reset')}
          </Button>
        }
      >
        {WEIGHT_KEYS.map((k) => (
          <Field
            key={k}
            label={<span title={t(`discovery.metric.${k}.help`)}>{t(`discovery.metric.${k}`)}</span>}
            hint={weights[k].toFixed(1)}
          >
            <Slider
              value={weights[k]}
              min={0}
              max={3}
              step={0.1}
              label={t(`discovery.metric.${k}`)}
              onChange={(v) => setWeights((prev) => ({ ...prev, [k]: v }))}
            />
          </Field>
        ))}
        {WEIGHT_KEYS.every((k) => weights[k] === 0) ? <Note tone="warn">{t('discovery.weightsZero')}</Note> : null}
      </ConfigSection>
      <ConfigSection title={t('discovery.cfg.run')}>
        {configError ? <Note tone="err">{configError}</Note> : null}
        <Button
          variant="primary"
          size="md"
          className="w-full"
          icon={Play}
          onClick={start}
          disabled={running || !!configError}
          title={configError || undefined}
        >
          {t('discovery.run')}
        </Button>
        <Button
          size="sm"
          className="w-full"
          icon={GitCompare}
          onClick={compareStrategies}
          disabled={running || !!configError}
          title={configError || t('discovery.compareHint')}
        >
          {t('discovery.compare')}
        </Button>
        {phase ? (
          <Hint>{t('discovery.phase', { n: phase === 'random' ? 1 : 2, s: t(`discovery.strategy.${phase}`) })}</Hint>
        ) : null}
        <JobBar job={job.job} running={running} error={job.error} onStop={job.stop} />
      </ConfigSection>
    </>
  );

  // ------------------------------------------------------------------ results
  const disclaimer = (
    <Note tone="warn">
      <strong className="font-semibold">{t('discovery.disclaimerTitle')}</strong> {t('discovery.disclaimer')}
      {cur && lang === 'en' && cur.result.disclaimer ? (
        <span className="mt-0.5 block text-[10px] opacity-80">
          {t('discovery.serverSays')}: {cur.result.disclaimer}
        </span>
      ) : null}
    </Note>
  );

  const candidatesPane = !cur ? (
    <section className="border border-ff-line bg-ff-panel">
      <EmptyState
        icon={Compass}
        title={t('discovery.emptyTitle')}
        description={t('discovery.emptyText')}
        action={
          <Button variant="primary" size="sm" icon={Play} onClick={start} disabled={running || !!configError}>
            {t('discovery.run')}
          </Button>
        }
      />
    </section>
  ) : (
    <>
      <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
        <section className="min-w-0 border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
            <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
              {t('discovery.history')}
            </span>
          </header>
          <div className="p-2">
            <LineChart
              height={190}
              ariaLabel={t('discovery.history')}
              xLabel={t('discovery.axis.evaluation')}
              yLabel={t('discovery.axis.best')}
              series={runs.map((r) => ({
                label: `${t(`discovery.strategy.${r.strategy}`)} · seed ${String(r.body.seed)}`,
                color: SERIES_COLORS[r.strategy === 'evolution' ? 0 : 1],
                values: r.result.history
              }))}
            />
          </div>
        </section>
        <section className="min-w-0 border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
            <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
              {runs.length > 1 ? t('discovery.cmpTitle') : t('discovery.runSummary')}
            </span>
          </header>
          <table className="ff-table">
            <thead>
              <tr>
                <th>{t('discovery.strategy')}</th>
                <th className="num">{t('discovery.best')}</th>
                <th className="num" title={t('discovery.toBestHint')}>
                  {t('discovery.toBest')}
                </th>
                <th className="num">{t('discovery.evals')}</th>
                <th className="num">ms</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((r, i) => (
                <tr
                  key={i}
                  className={cn('cursor-pointer', i === active && 'bg-ff-accent/10')}
                  onClick={() => setActive(i)}
                >
                  <td>
                    <StrategyChip strategy={r.strategy} />
                  </td>
                  <td className="num text-ff-accent">{r.result.best_score.toFixed(4)}</td>
                  <td className="num">{evaluationsToBest(r.result.history) ?? '—'}</td>
                  <td className="num">{r.result.evaluations}</td>
                  <td className="num">{Math.round(r.result.elapsed_ms)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-2.5 py-1.5 text-[10px] leading-relaxed text-ff-mute">
            {runs.length > 1
              ? t('discovery.cmpNote')
              : t('discovery.runNote', { seed: String(cur.body.seed), budget: String(cur.body.budget) })}
          </p>
        </section>
      </div>
      {cmpList.length ? (
        <ComparePanel
          list={cmpList}
          paramKeys={curKeys}
          onRemove={(r) => setCmp((p) => p.filter((x) => x !== r))}
          onClear={() => setCmp([])}
        />
      ) : sorted.length > 1 ? (
        <Hint>{t('discovery.compareIntro', { n: COMPARE_MAX })}</Hint>
      ) : null}
      {sorted.length ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
          {sorted.map((c) => (
            <CandidateCard
              key={`${active}-${c.rank}`}
              c={c}
              paramKeys={curKeys}
              onOpen={() => open(c.params)}
              onSave={() => save(c, cur)}
              saved={savedKeys.has(JSON.stringify(c.params))}
              compared={cmp.includes(c.rank)}
              compareFull={cmp.length >= COMPARE_MAX}
              onCompare={() => setCmp((p) => toggleCompare(p, c.rank))}
            />
          ))}
        </div>
      ) : (
        <Note tone="warn">{t('discovery.noCandidates')}</Note>
      )}
    </>
  );

  const savedPane = discoveries.length ? (
    <div className="grid grid-cols-1 gap-1.5 md:grid-cols-2 xl:grid-cols-3">
      {discoveries.map((d) => (
        <div key={d.id} className="flex items-center gap-2 border border-ff-line bg-ff-panel p-1.5">
          {d.thumbnail ? (
            <img
              src={d.thumbnail}
              alt=""
              className="h-[54px] w-[72px] shrink-0 border border-ff-line bg-black object-cover"
            />
          ) : (
            <div className="h-[54px] w-[72px] shrink-0 border border-dashed border-ff-line" />
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[11px] text-ff-ink" title={d.name}>
              {d.name}
            </div>
            <div className="font-mono text-[9.5px] text-ff-mute">
              {t('discovery.score')} {typeof d.metrics.score === 'number' ? d.metrics.score.toFixed(3) : '—'} ·{' '}
              {new Date(d.ts).toLocaleDateString(lang === 'en' ? 'en-GB' : 'ru-RU')}
            </div>
          </div>
          <IconButton icon={ArrowUpRight} label={t('discovery.open')} onClick={() => open(d.params)} />
          <IconButton
            icon={Trash2}
            label={t('common.delete')}
            onClick={() =>
              askConfirm({
                title: t('discovery.deleteTitle'),
                message: d.name,
                danger: true,
                confirmLabel: t('common.delete'),
                onConfirm: () => deleteDiscovery(d.id)
              })
            }
          />
        </div>
      ))}
    </div>
  ) : (
    <section className="border border-ff-line bg-ff-panel">
      <EmptyState icon={Compass} title={t('discovery.savedEmpty')} description={t('discovery.savedEmptyHint')} />
    </section>
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-ff-line bg-ff-panel px-2.5 py-1.5">
        <Compass size={14} className="text-ff-accent" aria-hidden />
        <h1 className="text-[12.5px] font-semibold text-ff-ink">{t('nav.discovery')}</h1>
        {cur ? <StrategyChip strategy={cur.strategy} /> : null}
        {cur ? (
          <span className="hidden font-mono text-[10px] text-ff-mute md:inline">
            {t('discovery.summary', {
              n: cur.result.evaluations,
              k: cur.result.candidates.length,
              ms: Math.round(cur.result.elapsed_ms)
            })}
          </span>
        ) : null}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <Select
            value={sortKey}
            onChange={setSortKey}
            className="w-[150px]"
            ariaLabel={t('discovery.sortBy')}
            disabled={!cur}
            options={SORT_KEYS.map((k) => ({
              value: k,
              label: `${t('discovery.sortBy')}: ${t(`discovery.metric.${k}`)}`
            }))}
          />
          <IconButton
            icon={sortDir === 'desc' ? ArrowDownWideNarrow : ArrowUpWideNarrow}
            disabled={!cur}
            label={sortDir === 'desc' ? t('discovery.sortDesc') : t('discovery.sortAsc')}
            onClick={() => setSortDir(sortDir === 'desc' ? 'asc' : 'desc')}
          />
          <Button
            size="xs"
            variant="ghost"
            icon={FileSpreadsheet}
            onClick={exportCsv}
            disabled={!cur}
            title={cur ? t('discovery.csvHint') : t('discovery.needRun')}
          >
            CSV
          </Button>
          <Button
            size="xs"
            variant="ghost"
            icon={FileJson}
            onClick={exportJson}
            disabled={!cur}
            title={cur ? t('discovery.jsonHint') : t('discovery.needRun')}
          >
            JSON
          </Button>
          <IconButton
            icon={HelpCircle}
            label={t('discovery.metricsTitle')}
            active={help}
            onClick={() => setHelp((v) => !v)}
          />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
        <div className="ff-scroll order-2 min-w-0 flex-1 space-y-2 p-2 lg:order-1 lg:overflow-y-auto">
          {disclaimer}
          {help ? <MetricsHelp /> : null}
          <Tabs
            value={pane}
            onChange={setPane}
            items={[
              {
                value: 'candidates',
                label: cur
                  ? `${t('discovery.candidates')} (${cur.result.candidates.length})`
                  : t('discovery.candidates')
              },
              { value: 'saved', label: `${t('discovery.savedList')} (${discoveries.length})` }
            ]}
          />
          {pane === 'candidates' ? candidatesPane : savedPane}
          {!help ? (
            <button
              type="button"
              className="text-[10.5px] text-ff-mute underline-offset-2 hover:text-ff-dim hover:underline"
              onClick={() => setHelp(true)}
            >
              {t('discovery.showMetricsHelp')}
            </button>
          ) : null}
        </div>
        <aside className="ff-scroll order-1 w-full shrink-0 border-b border-ff-line bg-ff-panel lg:order-2 lg:w-[300px] lg:overflow-y-auto lg:border-b-0 lg:border-l">
          {config}
        </aside>
      </div>
    </div>
  );
}
