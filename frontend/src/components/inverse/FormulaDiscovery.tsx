/**
 * Formula Discovery: which template of the formula library explains the current
 * target best (each family searched with the same budget, ranked by loss +
 * complexity penalty; templates within the tolerance are reported as equivalent).
 */
import { useEffect, useState } from 'react';
import { ArrowUpRight, Dices, Play, Sigma } from 'lucide-react';
import {
  inverseApi,
  type DiscoverResult,
  type DiscoverRow,
  type InverseAlign,
  type InverseCatalog,
  type InverseView
} from '../../api/inverse';
import { useFF } from '../../lib/store';
import Thumb from '../Thumb';
import { ConfigSection, Hint, JobBar } from '../research/parts';
import { useJob } from '../research/useJob';
import { Button, Chip, EmptyState, Field, IconButton, Note, NumberInput, Select, Slider, cn } from '../ui';
import { Compare } from './Results';
import { fmtFree, fmtNum, fmtPct, localizedNotes, toggleFamily } from './lib';

const RESOLUTIONS = [32, 48, 64, 96, 128, 192];

export default function FormulaDiscovery({
  catalog,
  getTarget,
  view,
  base,
  onOpen
}: {
  catalog: InverseCatalog | null;
  /** current editor target as a PNG data URL, or null when there is no usable target */
  getTarget: () => string | null;
  view: InverseView;
  base: { max_iter: number; escape_radius: number };
  onOpen: (params: Record<string, unknown>) => void;
}) {
  const { t, label, color, lang } = useFF();
  const [fams, setFams] = useState<string[]>([]);
  const [budget, setBudget] = useState(800);
  const [seed, setSeed] = useState(42);
  const [resolution, setResolution] = useState(64);
  const [cw, setCw] = useState(0.01);
  const [tol, setTol] = useState(0.01);
  const [align, setAlign] = useState<InverseAlign>('none');
  const [run, setRun] = useState<{ result: DiscoverResult; target: string } | null>(null);
  const [sel, setSel] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  const job = useJob<DiscoverResult>();

  useEffect(() => {
    if (catalog && !fams.length)
      setFams(catalog.discovery_families?.length ? catalog.discovery_families : catalog.families.map((f) => f.id));
  }, [catalog]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    const target = getTarget();
    if (!target) {
      setErr(t('inverse.err.noSource'));
      return;
    }
    setErr(null);
    const final = await job.run(() =>
      inverseApi.discoverJob({
        target,
        view,
        base,
        families: fams,
        budget_per_family: budget,
        seed,
        resolution,
        complexity_weight: cw,
        tolerance: tol,
        align
      })
    );
    if (final?.status === 'completed' && final.result) {
      setRun({ result: final.result, target });
      setSel(final.result.ranking[0]?.rank ?? 1);
    }
  };

  const rows = run?.result.ranking || [];
  const cur: DiscoverRow | undefined = rows.find((r) => r.rank === sel) ?? (rows.length ? rows[0] : undefined);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <div className="ff-scroll order-2 min-w-0 flex-1 space-y-2 p-2 lg:order-1 lg:overflow-y-auto">
        <Note tone="info">{t('inverse.fd.intro')}</Note>
        {!run ? (
          <section className="border border-ff-line bg-ff-panel">
            <EmptyState
              icon={Sigma}
              title={t('inverse.fd.emptyTitle')}
              description={t('inverse.fd.emptyText')}
              action={
                <Button
                  variant="primary"
                  size="sm"
                  icon={Play}
                  onClick={() => void start()}
                  disabled={job.running || !fams.length}
                >
                  {t('inverse.fd.run')}
                </Button>
              }
            />
          </section>
        ) : (
          <>
            {localizedNotes(run.result, lang).length ? (
              <Note tone="warn">
                <ul className="list-disc pl-4">
                  {localizedNotes(run.result, lang).map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              </Note>
            ) : null}
            <section className="border border-ff-line bg-ff-panel">
              <header className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
                <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
                  {t('inverse.fd.ranking')}
                </span>
                <span className="font-mono text-[10px] text-ff-mute">
                  {run.result.elapsed_s.toFixed(1)} s · seed {run.result.seed}
                </span>
              </header>
              <div className="ff-scroll overflow-x-auto">
                <table className="ff-table">
                  <thead>
                    <tr>
                      <th className="num">#</th>
                      <th>{t('inverse.fd.template')}</th>
                      <th>{t('inverse.fd.formula')}</th>
                      <th className="num">{t('inverse.m.complexity')}</th>
                      <th className="num">{t('inverse.m.loss')}</th>
                      <th className="num" title={t('inverse.fd.scoreHint')}>
                        {t('inverse.fd.score')}
                      </th>
                      <th className="num">IoU</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr
                        key={r.rank}
                        className={cn('cursor-pointer', r.rank === cur?.rank && 'bg-ff-accent/10')}
                        onClick={() => setSel(r.rank)}
                        aria-selected={r.rank === cur?.rank}
                      >
                        <td className="num">{r.rank}</td>
                        <td>
                          <div className="text-[11px]">{label(r.name)}</div>
                          <div className="font-mono text-[10px] text-ff-mute">{r.template}</div>
                        </td>
                        <td className="max-w-[320px] truncate font-mono text-[10.5px]" title={r.formula}>
                          {r.formula}
                        </td>
                        <td className="num">{r.complexity}</td>
                        <td className="num">{fmtNum(r.loss, 4)}</td>
                        <td className="num text-ff-accent">{fmtNum(r.score, 4)}</td>
                        <td className="num">{fmtPct(r.metrics.iou, 1)}</td>
                        <td>
                          {r.equivalent ? (
                            <Chip tone="ok" title={t('inverse.fd.equivalentHint')}>
                              {t('inverse.fd.equivalent')}
                            </Chip>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            {cur ? (
              <section className="border border-ff-line bg-ff-panel">
                <header className="flex flex-wrap items-center gap-1.5 border-b border-ff-line px-2.5 py-1.5">
                  <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
                    #{cur.rank} · {label(cur.name)}
                  </span>
                  <Button
                    size="xs"
                    variant="primary"
                    icon={ArrowUpRight}
                    className="ml-auto"
                    onClick={() => onOpen(cur.params)}
                  >
                    {t('inverse.openStudio')}
                  </Button>
                </header>
                <div className="space-y-2 p-2">
                  <div className="border border-ff-line bg-ff-bg/60 px-2 py-1.5">
                    <div className="font-mono text-[12px] text-ff-ink">{cur.formula}</div>
                    <div className="mt-0.5 font-mono text-[10.5px] text-ff-mute">
                      {fmtFree(cur.free, 6)} · {cur.evaluations} {t('inverse.axis.evals')} · {fmtNum(cur.elapsed_s, 2)}{' '}
                      s
                    </div>
                    {cur.alternatives_within_family?.length ? (
                      <div className="mt-1 text-[10.5px] text-ff-dim">
                        {t('inverse.fd.alternatives')}: {cur.alternatives_within_family.join('; ')}
                      </div>
                    ) : null}
                  </div>
                  <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,200px)]">
                    <Compare c={cur} target={run.target} />
                    <div>
                      <Thumb
                        params={cur.params}
                        color={color}
                        width={256}
                        height={256}
                        className="aspect-square w-full border border-ff-line"
                        alt={t('inverse.colorRender')}
                      />
                      <div className="mt-0.5 text-center text-[10px] uppercase tracking-[0.06em] text-ff-mute">
                        {t('inverse.colorRender')}
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            ) : null}
            <Note tone="info">{t('inverse.disclaimer')}</Note>
          </>
        )}
      </div>
      <aside className="ff-scroll order-1 w-full shrink-0 border-b border-ff-line bg-ff-panel lg:order-2 lg:w-[300px] lg:overflow-y-auto lg:border-b-0 lg:border-l">
        <ConfigSection title={t('inverse.families')}>
          {(catalog?.families || []).map((f) => (
            <label
              key={f.id}
              className="flex cursor-pointer items-start gap-1.5 rounded-[3px] px-1 py-0.5 hover:bg-ff-raise"
            >
              <input
                type="checkbox"
                className="mt-[3px] accent-[rgb(var(--ff-accent))]"
                checked={fams.includes(f.id)}
                onChange={() => setFams(toggleFamily(fams, f.id))}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] text-ff-ink">{label(f.name)}</span>
                <span className="block font-mono text-[9.5px] text-ff-mute">
                  {f.formula} · k={f.complexity}
                </span>
              </span>
            </label>
          ))}
          <Hint>{t('inverse.fd.familiesHint')}</Hint>
        </ConfigSection>
        <ConfigSection title={t('inverse.cfg.search')}>
          <div className="grid grid-cols-2 gap-1.5">
            <Field label={t('inverse.fd.budget')} hint="20–5000">
              <NumberInput
                value={budget}
                onChange={setBudget}
                min={20}
                max={5000}
                integer
                step={50}
                ariaLabel={t('inverse.fd.budget')}
              />
            </Field>
            <Field label={t('common.seed')}>
              <div className="flex gap-1">
                <NumberInput
                  value={seed}
                  onChange={setSeed}
                  min={0}
                  max={2147483647}
                  integer
                  ariaLabel={t('common.seed')}
                />
                <IconButton
                  icon={Dices}
                  label={t('inverse.newSeed')}
                  onClick={() => setSeed(Math.floor(Math.random() * 2 ** 31))}
                />
              </div>
            </Field>
            <Field label={t('inverse.searchRes')}>
              <Select
                value={String(resolution)}
                onChange={(v) => setResolution(Number(v))}
                ariaLabel={t('inverse.searchRes')}
                options={RESOLUTIONS.map((r) => ({ value: String(r), label: `${r}px` }))}
              />
            </Field>
            <Field label={t('inverse.align')}>
              <Select
                value={align}
                onChange={setAlign}
                ariaLabel={t('inverse.align')}
                options={[
                  { value: 'none', label: t('inverse.align.none') },
                  { value: 'similarity', label: t('inverse.align.similarity') }
                ]}
              />
            </Field>
          </div>
          <Field label={t('inverse.fd.complexityWeight')} hint={cw.toFixed(3)}>
            <Slider
              value={cw}
              min={0}
              max={0.1}
              step={0.001}
              onChange={setCw}
              label={t('inverse.fd.complexityWeight')}
            />
          </Field>
          <Field label={t('inverse.fd.tolerance')} hint={tol.toFixed(3)}>
            <Slider value={tol} min={0} max={0.1} step={0.001} onChange={setTol} label={t('inverse.fd.tolerance')} />
          </Field>
          <Hint>{t('inverse.fd.toleranceHint')}</Hint>
        </ConfigSection>
        <ConfigSection title={t('inverse.cfg.run')}>
          {err ? <Note tone="warn">{err}</Note> : null}
          {!fams.length ? <Note tone="warn">{t('inverse.err.noFamily')}</Note> : null}
          <Button
            variant="primary"
            size="md"
            className="w-full"
            icon={Play}
            onClick={() => void start()}
            disabled={job.running || !fams.length}
          >
            {t('inverse.fd.run')}
          </Button>
          <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
          <Hint>{t('inverse.fd.targetHint')}</Hint>
        </ConfigSection>
      </aside>
    </div>
  );
}
