/**
 * Hand-written SVG charts for the Research Lab and Discovery (no chart library).
 * They only *display* numbers returned by the backend.
 */
import React from 'react';
import type { BoxRow } from '../../api/types';
import { SERIES_COLORS } from './chartColors';
import { extent, fmt, fmtTick, linearScale, niceTicks } from './lib';

// Re-exported for modules outside this package's refactor scope that still import it from here.
export { SERIES_COLORS };

const C_LINE = 'rgb(var(--ff-line))';
const C_MUTE = 'rgb(var(--ff-mute))';
const C_BG = 'rgb(var(--ff-bg))';
const C_INK = 'rgb(var(--ff-dim))';

const W = 560;
const PAD = { l: 50, r: 12, t: 12, b: 34 };

interface AxisSpec {
  domain: [number, number];
  label: string;
  /** values are log2 of the real value; ticks labelled 2^k */
  log2?: boolean;
}

function Frame({
  x,
  y,
  height,
  ariaLabel,
  children
}: {
  x: AxisSpec;
  y: AxisSpec;
  height: number;
  ariaLabel: string;
  children: (sx: (v: number) => number, sy: (v: number) => number) => React.ReactNode;
}) {
  const H = height;
  const sx = linearScale(x.domain[0], x.domain[1], PAD.l, W - PAD.r);
  const sy = linearScale(y.domain[0], y.domain[1], H - PAD.b, PAD.t);
  const xt = x.log2
    ? {
        ticks: Array.from(
          { length: Math.floor(x.domain[1]) - Math.ceil(x.domain[0]) + 1 },
          (_, i) => Math.ceil(x.domain[0]) + i
        ),
        step: 1
      }
    : niceTicks(x.domain[0], x.domain[1], 6);
  const yt = niceTicks(y.domain[0], y.domain[1], 5);
  const clipId = React.useId().replace(/:/g, '');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full select-none" role="img" aria-label={ariaLabel}>
      <defs>
        <clipPath id={clipId}>
          <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} />
        </clipPath>
      </defs>
      <rect x={PAD.l} y={PAD.t} width={W - PAD.l - PAD.r} height={H - PAD.t - PAD.b} fill={C_BG} stroke={C_LINE} />
      {xt.ticks.map((v) => (
        <g key={`x${v}`}>
          <line
            x1={sx(v)}
            x2={sx(v)}
            y1={PAD.t}
            y2={H - PAD.b}
            stroke={C_LINE}
            strokeOpacity={0.55}
            strokeDasharray="2 3"
          />
          <text
            x={sx(v)}
            y={H - PAD.b + 11}
            fill={C_MUTE}
            fontSize="9"
            textAnchor="middle"
            fontFamily="JetBrains Mono, monospace"
          >
            {x.log2 ? String(2 ** v) : fmtTick(v, xt.step)}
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
            stroke={C_LINE}
            strokeOpacity={0.55}
            strokeDasharray="2 3"
          />
          <text
            x={PAD.l - 5}
            y={sy(v) + 3}
            fill={C_MUTE}
            fontSize="9"
            textAnchor="end"
            fontFamily="JetBrains Mono, monospace"
          >
            {fmtTick(v, yt.step)}
          </text>
        </g>
      ))}
      <text x={(PAD.l + W - PAD.r) / 2} y={H - 4} fill={C_INK} fontSize="10" textAnchor="middle">
        {x.label}
      </text>
      <text
        x={11}
        y={(PAD.t + H - PAD.b) / 2}
        fill={C_INK}
        fontSize="10"
        textAnchor="middle"
        transform={`rotate(-90 11 ${(PAD.t + H - PAD.b) / 2})`}
      >
        {y.label}
      </text>
      <g clipPath={`url(#${clipId})`}>{children(sx, sy)}</g>
    </svg>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 px-1 text-[10.5px] text-ff-dim">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          <svg width="16" height="6" aria-hidden>
            <line
              x1="0"
              x2="16"
              y1="3"
              y2="3"
              stroke={it.color}
              strokeWidth="2"
              strokeDasharray={it.dashed ? '3 2' : undefined}
            />
          </svg>
          {it.label}
        </span>
      ))}
    </div>
  );
}

export function ChartEmpty({ height = 200, text }: { height?: number; text: string }) {
  return (
    <div
      className="flex items-center justify-center border border-dashed border-ff-line bg-ff-bg/50 text-[11px] text-ff-mute"
      style={{ height }}
    >
      {text}
    </div>
  );
}

// ------------------------------------------------------------------ log-log box-counting chart

export interface LogLogSeries {
  key: string;
  label: string;
  color?: string;
  rows: BoxRow[];
  dimension?: number;
  intercept?: number;
}

export function LogLogChart({
  series,
  height = 240,
  labels
}: {
  series: LogLogSeries[];
  height?: number;
  labels: { x: string; y: string; fit: string; inFit: string; outFit: string; aria: string };
}) {
  const all = series.flatMap((s) => s.rows);
  if (!all.length) return <ChartEmpty height={height} text="—" />;
  const xd = extent(all.map((r) => r.log_inv_size));
  const yd = extent(all.map((r) => r.log_count));
  const single = series.length === 1;
  return (
    <div>
      <Frame
        x={{ domain: xd, label: labels.x }}
        y={{ domain: yd, label: labels.y }}
        height={height}
        ariaLabel={labels.aria}
      >
        {(sx, sy) =>
          series.map((s, si) => {
            const color = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
            const fitRows = s.rows.filter((r) => r.used_in_fit);
            const hasFit =
              fitRows.length >= 2 &&
              s.dimension !== undefined &&
              s.intercept !== undefined &&
              Number.isFinite(s.dimension) &&
              Number.isFinite(s.intercept);
            const x0 = Math.min(...fitRows.map((r) => r.log_inv_size));
            const x1 = Math.max(...fitRows.map((r) => r.log_inv_size));
            return (
              <g key={s.key}>
                {hasFit ? (
                  <line
                    x1={sx(x0)}
                    y1={sy((s.dimension as number) * x0 + (s.intercept as number))}
                    x2={sx(x1)}
                    y2={sy((s.dimension as number) * x1 + (s.intercept as number))}
                    stroke={color}
                    strokeWidth={1.4}
                    strokeOpacity={single ? 0.9 : 0.75}
                  />
                ) : null}
                {s.rows.map((r) => (
                  <circle
                    key={r.box_size}
                    cx={sx(r.log_inv_size)}
                    cy={sy(r.log_count)}
                    r={2.8}
                    fill={r.used_in_fit ? color : C_BG}
                    stroke={color}
                    strokeWidth={1.1}
                    opacity={r.used_in_fit ? 1 : 0.4}
                  >
                    <title>{`${s.label}: s = ${r.box_size}, N = ${r.count}${r.used_in_fit ? '' : ` (${labels.outFit})`}`}</title>
                  </circle>
                ))}
              </g>
            );
          })
        }
      </Frame>
      <Legend
        items={
          single
            ? [
                { label: labels.inFit, color: SERIES_COLORS[0] },
                {
                  label: `${labels.fit}${series[0].dimension !== undefined ? ` · D̂ = ${fmt(series[0].dimension)}` : ''}`,
                  color: series[0].color || SERIES_COLORS[0]
                },
                { label: labels.outFit, color: C_MUTE, dashed: true }
              ]
            : series.map((s, i) => ({
                label: `${s.label}${s.dimension !== undefined ? ` · ${fmt(s.dimension, 3)}` : ''}`,
                color: s.color || SERIES_COLORS[i % SERIES_COLORS.length]
              }))
        }
      />
    </div>
  );
}

// ------------------------------------------------------------------ estimate vs parameter with CI bars

export interface ErrorPoint {
  x: number;
  y: number | null;
  lo: number | null;
  hi: number | null;
  note?: string;
}

export function ErrorBarChart({
  points,
  xLabel,
  yLabel,
  log2X,
  reference,
  height = 230,
  ariaLabel,
  seriesLabel,
  ciLabel
}: {
  points: ErrorPoint[];
  xLabel: string;
  yLabel: string;
  log2X?: boolean;
  reference?: { value: number; label: string } | null;
  height?: number;
  ariaLabel: string;
  seriesLabel: string;
  ciLabel: string;
}) {
  if (!points.length) return <ChartEmpty height={height} text="—" />;
  const tx = (v: number) => (log2X ? Math.log2(v) : v);
  const ok = points.filter((p) => p.y !== null && Number.isFinite(p.y));
  const yVals = ok.flatMap((p) => [
    p.y as number,
    ...(p.lo !== null && Number.isFinite(p.lo) ? [p.lo] : []),
    ...(p.hi !== null && Number.isFinite(p.hi) ? [p.hi] : [])
  ]);
  if (reference) yVals.push(reference.value);
  const xd: [number, number] = log2X
    ? [
        Math.floor(Math.min(...points.map((p) => tx(p.x)))) - 0.3,
        Math.ceil(Math.max(...points.map((p) => tx(p.x)))) + 0.3
      ]
    : extent(
        points.map((p) => p.x),
        0.05
      );
  const yd = extent(yVals.length ? yVals : [0, 1], 0.1);
  const color = SERIES_COLORS[0];
  return (
    <div>
      <Frame
        x={{ domain: xd, label: xLabel, log2: log2X }}
        y={{ domain: yd, label: yLabel }}
        height={height}
        ariaLabel={ariaLabel}
      >
        {(sx, sy) => (
          <g>
            {reference ? (
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={sy(reference.value)}
                y2={sy(reference.value)}
                stroke={SERIES_COLORS[2]}
                strokeWidth={1.2}
                strokeDasharray="5 4"
              />
            ) : null}
            {ok.length > 1 ? (
              <polyline
                fill="none"
                stroke={color}
                strokeOpacity={0.55}
                strokeWidth={1.2}
                points={ok.map((p) => `${sx(tx(p.x))},${sy(p.y as number)}`).join(' ')}
              />
            ) : null}
            {points.map((p, i) => {
              const cx = sx(tx(p.x));
              if (p.y === null || !Number.isFinite(p.y)) {
                return (
                  <g key={i}>
                    <text x={cx} y={sy(yd[0]) - 4} fill="rgb(var(--ff-err))" fontSize="11" textAnchor="middle">
                      ×
                    </text>
                    <title>{`${p.x}: ${p.note || '—'}`}</title>
                  </g>
                );
              }
              const hasCi = p.lo !== null && p.hi !== null && Number.isFinite(p.lo) && Number.isFinite(p.hi);
              return (
                <g key={i}>
                  {hasCi ? (
                    <g stroke={color} strokeWidth={1}>
                      <line x1={cx} x2={cx} y1={sy(p.lo as number)} y2={sy(p.hi as number)} />
                      <line x1={cx - 3} x2={cx + 3} y1={sy(p.lo as number)} y2={sy(p.lo as number)} />
                      <line x1={cx - 3} x2={cx + 3} y1={sy(p.hi as number)} y2={sy(p.hi as number)} />
                    </g>
                  ) : null}
                  <circle cx={cx} cy={sy(p.y)} r={3} fill={color}>
                    <title>{`${p.x}: ${fmt(p.y)}${hasCi ? ` [${fmt(p.lo)}; ${fmt(p.hi)}]` : ''}`}</title>
                  </circle>
                </g>
              );
            })}
          </g>
        )}
      </Frame>
      <Legend
        items={[
          { label: seriesLabel, color },
          { label: ciLabel, color: SERIES_COLORS[0] },
          ...(reference ? [{ label: reference.label, color: SERIES_COLORS[2], dashed: true }] : [])
        ]}
      />
    </div>
  );
}

// ------------------------------------------------------------------ simple line chart (discovery history)

export function LineChart({
  series,
  xLabel,
  yLabel,
  height = 200,
  ariaLabel,
  yDomain
}: {
  series: { label: string; color?: string; values: number[] }[];
  xLabel: string;
  yLabel: string;
  height?: number;
  ariaLabel: string;
  yDomain?: [number, number];
}) {
  const maxLen = Math.max(0, ...series.map((s) => s.values.length));
  if (!maxLen) return <ChartEmpty height={height} text="—" />;
  const xd: [number, number] = [1, Math.max(2, maxLen)];
  const yd =
    yDomain ||
    extent(
      series.flatMap((s) => s.values),
      0.08
    );
  return (
    <div>
      <Frame x={{ domain: xd, label: xLabel }} y={{ domain: yd, label: yLabel }} height={height} ariaLabel={ariaLabel}>
        {(sx, sy) =>
          series.map((s, si) => {
            const color = s.color || SERIES_COLORS[si % SERIES_COLORS.length];
            // step-wise polyline (best-so-far curves are monotone step functions)
            const pts: string[] = [];
            s.values.forEach((v, i) => {
              if (i > 0) pts.push(`${sx(i + 1)},${sy(s.values[i - 1])}`);
              pts.push(`${sx(i + 1)},${sy(v)}`);
            });
            return <polyline key={s.label} fill="none" stroke={color} strokeWidth={1.5} points={pts.join(' ')} />;
          })
        }
      </Frame>
      <Legend
        items={series.map((s, i) => ({ label: s.label, color: s.color || SERIES_COLORS[i % SERIES_COLORS.length] }))}
      />
    </div>
  );
}
