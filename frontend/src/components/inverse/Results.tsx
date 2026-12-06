/** Ranked candidates, comparison views and convergence of an inverse search. */
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight, Download, GitCompareArrows, Info, Sigma } from 'lucide-react';
import { downloadBlob } from '../../api/client';
import type { InverseCandidate, InverseResult } from '../../api/inverse';
import { useFF } from '../../lib/store';
import Thumb from '../Thumb';
import { ChartEmpty, Legend } from '../research/charts';
import { SERIES_COLORS } from '../research/chartColors';
import { extent, fmtTick, linearScale, niceTicks } from '../research/lib';
import { Button, Chip, Note, Select, Slider, Tabs } from '../ui';
import { cn } from '../../lib/cn';
import {
  SORT_KEYS,
  cleanTrace,
  fmtFree,
  fmtNum,
  fmtPct,
  improvement,
  slugify,
  sortCandidates,
  localizedAmbiguity,
  localizedNotes,
  type SortKey
} from './lib';
import { dataUrlToBlob } from './png';

// ------------------------------------------------------------------ convergence chart

const W = 560;
const PAD = { l: 50, r: 12, t: 12, b: 34 };

export function ConvergenceChart({ result, height = 200 }: { result: InverseResult; height?: number }) {
  const { t } = useFF();
  const pts = cleanTrace(result.trace);
  if (pts.length < 1) return <ChartEmpty height={height} text={t('inverse.noTrace')} />;
  const base = result.baseline?.best_loss;
  const hasBase = typeof base === 'number' && Number.isFinite(base);
  const xd: [number, number] = [0, Math.max(pts[pts.length - 1].evals, 1)];
  const yd = extent([...pts.map((p) => p.best_loss), ...(hasBase ? [base] : [])], 0.08);
  const sx = linearScale(xd[0], xd[1], PAD.l, W - PAD.r);
  const sy = linearScale(yd[0], yd[1], height - PAD.b, PAD.t);
  const xt = niceTicks(xd[0], xd[1], 6);
  const yt = niceTicks(yd[0], yd[1], 5);
  const line: string[] = [];
  pts.forEach((p, i) => {
    if (i > 0) line.push(`${sx(p.evals)},${sy(pts[i - 1].best_loss)}`);
    line.push(`${sx(p.evals)},${sy(p.best_loss)}`);
  });
  const mute = 'rgb(var(--ff-mute))';
  const grid = 'rgb(var(--ff-line))';
  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="block h-auto w-full select-none"
        role="img"
        aria-label={t('inverse.convergence')}
      >
        <rect
          x={PAD.l}
          y={PAD.t}
          width={W - PAD.l - PAD.r}
          height={height - PAD.t - PAD.b}
          fill="rgb(var(--ff-bg))"
          stroke={grid}
        />
        {xt.ticks.map((v) => (
          <g key={`x${v}`}>
            <line
              x1={sx(v)}
              x2={sx(v)}
              y1={PAD.t}
              y2={height - PAD.b}
              stroke={grid}
              strokeOpacity={0.55}
              strokeDasharray="2 3"
            />
            <text
              x={sx(v)}
              y={height - PAD.b + 11}
              fill={mute}
              fontSize="9"
              textAnchor="middle"
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtTick(v, xt.step)}
            </text>
          </g>
        ))}
        {yt.ticks.map((v) => (
          <g key={`y${v}`}>
            <line
              x1={PAD.l}
              x2={W - PAD.r}
              y1={sy(v)}
              y2={sy(v)}
              stroke={grid}
              strokeOpacity={0.55}
              strokeDasharray="2 3"
            />
            <text
              x={PAD.l - 5}
              y={sy(v) + 3}
              fill={mute}
              fontSize="9"
              textAnchor="end"
              fontFamily="JetBrains Mono, monospace"
            >
              {fmtTick(v, yt.step)}
            </text>
          </g>
        ))}
        <text x={(PAD.l + W - PAD.r) / 2} y={height - 4} fill="rgb(var(--ff-dim))" fontSize="10" textAnchor="middle">
          {t('inverse.axis.evals')}
        </text>
        <text
          x={11}
          y={(PAD.t + height - PAD.b) / 2}
          fill="rgb(var(--ff-dim))"
          fontSize="10"
          textAnchor="middle"
          transform={`rotate(-90 11 ${(PAD.t + height - PAD.b) / 2})`}
        >
          {t('inverse.axis.loss')}
        </text>
        {hasBase ? (
          <line
            x1={PAD.l}
            x2={W - PAD.r}
            y1={sy(base)}
            y2={sy(base)}
            stroke={SERIES_COLORS[3]}
            strokeWidth={1.2}
            strokeDasharray="5 4"
          />
        ) : null}
        <polyline fill="none" stroke={SERIES_COLORS[0]} strokeWidth={1.6} points={line.join(' ')} />
        {pts.map((p) => (
          <circle key={p.evals} cx={sx(p.evals)} cy={sy(p.best_loss)} r={1.8} fill={SERIES_COLORS[0]}>
            <title>{`${p.evals}: ${fmtNum(p.best_loss, 5)}`}</title>
          </circle>
        ))}
      </svg>
      <Legend
        items={[
          { label: `${t('inverse.method')}: ${t(`inverse.method.${result.method}`)}`, color: SERIES_COLORS[0] },
          ...(hasBase ? [{ label: t('inverse.baselineLine'), color: SERIES_COLORS[3], dashed: true }] : [])
        ]}
      />
    </div>
  );
}

// ------------------------------------------------------------------ compare views

type CompareMode = 'side' | 'slider' | 'blink' | 'diff';

function MaskImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      className={cn('block aspect-square w-full border border-ff-line bg-black', className)}
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

function Caption({ children }: { children: React.ReactNode }) {
  return <div className="mt-0.5 text-center text-[10px] uppercase tracking-[0.06em] text-ff-mute">{children}</div>;
}

export function DiffLegend() {
  const { t } = useFF();
  const items: [string, string][] = [
    ['#22d3ee', t('inverse.diff.match')],
    ['#d946ef', t('inverse.diff.missing')],
    ['#f59e0b', t('inverse.diff.extra')],
    ['#0b0d12', t('inverse.diff.neither')]
  ];
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-ff-dim">
      {items.map(([c, l]) => (
        <span key={l} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 border border-ff-line" style={{ background: c }} aria-hidden /> {l}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="h-2.5 w-2.5 border border-white" aria-hidden /> {t('inverse.diff.protected')}
      </span>
    </div>
  );
}

export function Compare({ c, target }: { c: { mask: string; diff: string; rank: number }; target: string }) {
  const { t } = useFF();
  const [mode, setMode] = useState<CompareMode>('side');
  const [split, setSplit] = useState(50);
  const [blinkOn, setBlinkOn] = useState(false);
  useEffect(() => {
    if (mode !== 'blink') return undefined;
    const id = setInterval(() => setBlinkOn((v) => !v), 600);
    return () => clearInterval(id);
  }, [mode]);
  return (
    <div className="space-y-1.5">
      <Tabs
        value={mode}
        onChange={setMode}
        items={(['side', 'slider', 'blink', 'diff'] as CompareMode[]).map((m) => ({
          value: m,
          label: t(`inverse.cmp.${m}`)
        }))}
      />
      {mode === 'side' ? (
        <div className="grid grid-cols-2 gap-1.5">
          <div>
            <MaskImg src={target} alt={t('inverse.targetMask')} />
            <Caption>{t('inverse.targetMask')}</Caption>
          </div>
          <div>
            <MaskImg src={c.mask} alt={t('inverse.candidateMask')} />
            <Caption>
              {t('inverse.candidateMask')} #{c.rank}
            </Caption>
          </div>
        </div>
      ) : mode === 'slider' ? (
        <div className="mx-auto max-w-[360px]">
          <div className="relative">
            <MaskImg src={target} alt={t('inverse.targetMask')} />
            <img
              src={c.mask}
              alt={t('inverse.candidateMask')}
              draggable={false}
              className="absolute inset-0 h-full w-full"
              style={{ imageRendering: 'pixelated', clipPath: `inset(0 0 0 ${split}%)` }}
            />
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-ff-accent"
              style={{ left: `${split}%` }}
              aria-hidden
            />
          </div>
          <Slider value={split} min={0} max={100} step={1} onChange={setSplit} label={t('inverse.cmp.split')} />
          <div className="flex justify-between text-[10px] text-ff-mute">
            <span>{t('inverse.targetMask')}</span>
            <span>{t('inverse.candidateMask')}</span>
          </div>
        </div>
      ) : mode === 'blink' ? (
        <div className="mx-auto max-w-[360px]">
          <MaskImg
            src={blinkOn ? c.mask : target}
            alt={blinkOn ? t('inverse.candidateMask') : t('inverse.targetMask')}
          />
          <Caption>{blinkOn ? `${t('inverse.candidateMask')} #${c.rank}` : t('inverse.targetMask')}</Caption>
        </div>
      ) : (
        <div className="mx-auto max-w-[360px] space-y-1">
          <MaskImg src={c.diff} alt={t('inverse.diffMap')} />
          <DiffLegend />
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ metrics

function M({ label, value, title, tone }: { label: string; value: React.ReactNode; title?: string; tone?: string }) {
  return (
    <div className="min-w-0 border border-ff-line bg-ff-bg/60 px-2 py-1" title={title}>
      <div className="truncate text-[9.5px] uppercase tracking-[0.07em] text-ff-mute">{label}</div>
      <div className={cn('truncate font-mono text-[12.5px] tabular-nums', tone || 'text-ff-ink')}>{value}</div>
    </div>
  );
}

function MetricGrid({ c }: { c: InverseCandidate }) {
  const { t } = useFF();
  const m = c.metrics;
  const iouTone = m.iou >= 0.9 ? 'text-ff-ok' : m.iou >= 0.7 ? 'text-ff-warn' : 'text-ff-err';
  const opt: [string, number | null, string][] = [
    ['roi_error', m.roi_error, t('inverse.m.roi_error.help')],
    ['outside_error', m.outside_error, t('inverse.m.outside_error.help')],
    ['protected_error', m.protected_error, t('inverse.m.protected_error.help')]
  ];
  return (
    <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
      <M label={t('inverse.m.loss')} value={fmtNum(c.loss, 5)} title={t('inverse.m.loss.help')} tone="text-ff-accent" />
      <M label="IoU" value={fmtPct(m.iou, 2)} title={t('inverse.m.iou.help')} tone={iouTone} />
      <M label="Dice" value={fmtPct(m.dice, 2)} title={t('inverse.m.dice.help')} />
      <M
        label={t('inverse.m.pixel_accuracy')}
        value={fmtPct(m.pixel_accuracy, 2)}
        title={t('inverse.m.pixel_accuracy.help')}
      />
      <M
        label={t('inverse.m.boundary')}
        value={m.boundary_mean_px === null ? '—' : `${fmtNum(m.boundary_mean_px, 2)} px`}
        title={t('inverse.m.boundary.help')}
      />
      <M
        label="HD95"
        value={m.boundary_hd95_px === null ? '—' : `${fmtNum(m.boundary_hd95_px, 1)} px`}
        title={t('inverse.m.hd95.help')}
      />
      <M label="SSIM" value={fmtNum(m.ssim, 3)} title={t('inverse.m.ssim.help')} />
      <M label={t('inverse.m.complexity')} value={c.complexity} title={t('inverse.m.complexity.help')} />
      {opt
        .filter(([, v]) => v !== null)
        .map(([k, v, help]) => (
          <M
            key={k}
            label={t(`inverse.m.${k}`)}
            value={fmtPct(v, 2)}
            title={help}
            tone={(v as number) > 0.1 ? 'text-ff-warn' : undefined}
          />
        ))}
    </div>
  );
}

// ------------------------------------------------------------------ main view

export default function Results({
  result,
  target,
  famName,
  onOpen,
  actions
}: {
  result: InverseResult;
  /** target mask (data URL) the search was run against */
  target: string;
  famName: (id: string) => string;
  onOpen: (c: InverseCandidate) => void;
  actions?: React.ReactNode;
}) {
  const { t, color, lang } = useFF();
  const notes = localizedNotes(result, lang);
  const ambiguity = localizedAmbiguity(result, lang);
  const [sortKey, setSortKey] = useState<SortKey>('loss');
  const sorted = useMemo(() => sortCandidates(result.candidates, sortKey), [result, sortKey]);
  const [sel, setSel] = useState<number>(result.candidates[0]?.rank ?? 1);
  useEffect(() => setSel(result.candidates[0]?.rank ?? 1), [result]);
  const best = result.candidates.length ? result.candidates[0] : undefined;
  const c = result.candidates.find((x) => x.rank === sel) ?? best;
  const gain = improvement(best?.loss, result.baseline?.best_loss);

  return (
    <div className="space-y-2">
      {/* honest status messages */}
      {!result.candidates.length ? <Note tone="err">{t('inverse.noCandidates')}</Note> : null}
      {result.candidates.length && !result.reachable ? (
        <Note tone="warn">
          <div className="flex items-start gap-1.5">
            <AlertTriangle size={13} className="mt-[1px] shrink-0" aria-hidden />
            <span>
              <strong className="font-semibold">{t('inverse.unreachable')}</strong>{' '}
              {t('inverse.unreachableText', { iou: fmtPct(best?.metrics.iou, 1) })}
            </span>
          </div>
        </Note>
      ) : null}
      {result.candidates.length && result.reachable ? (
        <Note tone="ok">{t('inverse.reachable', { iou: fmtPct(best?.metrics.iou, 1) })}</Note>
      ) : null}
      {ambiguity ? (
        <Note tone="warn">
          <strong className="font-semibold">{t('inverse.ambiguityTitle')}</strong> {t('inverse.ambiguityText')}
          <span className="mt-0.5 block opacity-85">
            {t('inverse.serverSays')}: {ambiguity}
          </span>
        </Note>
      ) : null}
      {notes.length ? (
        <Note tone="info">
          <div className="mb-0.5 flex items-center gap-1 font-medium">
            <Info size={12} aria-hidden /> {t('inverse.notes')}
          </div>
          <ul className="list-disc pl-4">
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </Note>
      ) : null}
      <Note tone="info">{t('inverse.disclaimer')}</Note>

      <div className="grid gap-2 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* candidate list */}
        <section className="min-w-0 border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center justify-between gap-2 border-b border-ff-line px-2.5">
            <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
              {t('inverse.candidates')} ({result.candidates.length})
            </span>
            <Select
              value={sortKey}
              onChange={setSortKey}
              className="w-[150px]"
              ariaLabel={t('inverse.sortBy')}
              options={SORT_KEYS.map((k) => ({ value: k, label: `${t('inverse.sortBy')}: ${t(`inverse.sort.${k}`)}` }))}
            />
          </header>
          <ul
            className="ff-scroll max-h-[520px] divide-y divide-ff-line/60 overflow-y-auto"
            role="listbox"
            aria-label={t('inverse.candidates')}
          >
            {sorted.map((x) => (
              <li key={x.rank} role="option" aria-selected={x.rank === c?.rank}>
                <button
                  type="button"
                  onClick={() => setSel(x.rank)}
                  className={cn(
                    'flex w-full gap-2 px-2 py-1.5 text-left transition-colors hover:bg-ff-raise',
                    x.rank === c?.rank && 'bg-ff-accent/10'
                  )}
                >
                  <img
                    src={x.mask}
                    alt=""
                    className="h-[52px] w-[52px] shrink-0 border border-ff-line bg-black"
                    style={{ imageRendering: 'pixelated' }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1">
                      <Chip tone="accent">#{x.rank}</Chip>
                      <Chip>{famName(x.family)}</Chip>
                      {x.ambiguous_with.length ? (
                        <Chip tone="warn" title={t('inverse.ambiguousHint')}>
                          {t('inverse.ambiguous')} {x.ambiguous_with.map((r) => `#${r}`).join(' ')}
                        </Chip>
                      ) : null}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[11px] text-ff-ink" title={x.formula}>
                      {x.formula}
                    </div>
                    <div className="truncate font-mono text-[10px] text-ff-mute">
                      {t('inverse.m.loss')} {fmtNum(x.loss, 4)} · IoU {fmtPct(x.metrics.iou, 1)} · Dice{' '}
                      {fmtPct(x.metrics.dice, 1)} · SSIM {fmtNum(x.metrics.ssim, 3)} · ∂{' '}
                      {fmtNum(x.metrics.boundary_mean_px, 2)} px
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {/* selected candidate */}
        {c ? (
          <section className="min-w-0 border border-ff-line bg-ff-panel">
            <header className="flex flex-wrap items-center gap-1.5 border-b border-ff-line px-2.5 py-1.5">
              <Sigma size={13} className="text-ff-accent" aria-hidden />
              <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
                {t('inverse.selected')} #{c.rank}
              </span>
              <div className="ml-auto flex flex-wrap gap-1">
                <Button size="xs" variant="primary" icon={ArrowUpRight} onClick={() => onOpen(c)}>
                  {t('inverse.openStudio')}
                </Button>
                <Button
                  size="xs"
                  icon={Download}
                  onClick={() =>
                    downloadBlob(dataUrlToBlob(c.diff), `inverse_diff_${slugify(c.family)}_rank${c.rank}.png`)
                  }
                >
                  {t('inverse.exportDiff')}
                </Button>
              </div>
            </header>
            <div className="space-y-2 p-2">
              <div className="border border-ff-line bg-ff-bg/60 px-2 py-1.5">
                <div className="font-mono text-[12px] text-ff-ink">{c.formula}</div>
                <div className="mt-0.5 font-mono text-[10.5px] text-ff-mute">
                  {famName(c.family)} · {fmtFree(c.free, 6)}
                </div>
              </div>
              <MetricGrid c={c} />
              <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_minmax(0,200px)]">
                <Compare c={c} target={target} />
                <div>
                  <Thumb
                    params={c.params}
                    color={color}
                    width={256}
                    height={256}
                    className="aspect-square w-full border border-ff-line"
                    alt={t('inverse.colorRender')}
                  />
                  <Caption>{t('inverse.colorRender')}</Caption>
                </div>
              </div>
            </div>
          </section>
        ) : null}
      </div>

      <div className="grid gap-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
        <section className="min-w-0 border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center border-b border-ff-line px-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
            {t('inverse.convergence')}
          </header>
          <div className="p-2">
            <ConvergenceChart result={result} />
          </div>
        </section>
        <section className="min-w-0 border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center gap-1.5 border-b border-ff-line px-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
            <GitCompareArrows size={12} aria-hidden /> {t('inverse.baseline')}
          </header>
          {result.baseline ? (
            <div className="p-2">
              <table className="ff-table">
                <thead>
                  <tr>
                    <th />
                    <th className="num">{t('inverse.m.loss')}</th>
                    <th className="num">IoU</th>
                    <th className="num">{t('inverse.evals')}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{t(`inverse.method.${result.method}`)}</td>
                    <td className="num text-ff-accent">{fmtNum(best?.loss, 4)}</td>
                    <td className="num">{fmtPct(best?.metrics.iou, 1)}</td>
                    <td className="num">{result.evaluations}</td>
                  </tr>
                  <tr>
                    <td>{t('inverse.method.random')}</td>
                    <td className="num">{fmtNum(result.baseline.best_loss, 4)}</td>
                    <td className="num">{fmtPct(result.baseline.best_metrics.iou, 1)}</td>
                    <td className="num">{result.baseline.evaluations}</td>
                  </tr>
                </tbody>
              </table>
              {result.baseline.best_formula ? (
                <p className="mt-1 truncate font-mono text-[10px] text-ff-mute" title={result.baseline.best_formula}>
                  {t('inverse.baselineBest')}: {result.baseline.best_formula}
                </p>
              ) : null}
              {gain !== null ? (
                <p className={cn('mt-1 text-[11px]', gain > 0 ? 'text-ff-ok' : 'text-ff-warn')}>
                  {gain > 0 ? t('inverse.beatsBaseline', { p: fmtPct(gain, 0) }) : t('inverse.notBeatsBaseline')}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="p-2.5 text-[11px] text-ff-mute">
              {result.method === 'random' ? t('inverse.baselineIsMethod') : t('inverse.noBaseline')}
            </p>
          )}
          <div className="flex flex-wrap gap-x-3 gap-y-0.5 border-t border-ff-line/60 px-2.5 py-1 font-mono text-[10px] text-ff-mute">
            <span>
              {t('inverse.evals')}: {result.evaluations}
            </span>
            <span>
              {t('inverse.elapsed')}: {result.elapsed_s.toFixed(2)} s
            </span>
            <span>seed {result.seed}</span>
            <span>
              {t('inverse.searchRes')}: {result.resolution}px
            </span>
            <span>{result.engine}</span>
          </div>
        </section>
      </div>
      {actions ? <div className="flex flex-wrap gap-1.5">{actions}</div> : null}
    </div>
  );
}
