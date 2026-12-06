import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Microscope, Play, Square } from 'lucide-react';
import { api, errorText, isAbort } from '../../api/client';
import type { MeasureResult } from '../../api/types';
import Thumb from '../Thumb';
import { Button, Chip, Field, Note, Select, Stat } from '../ui';
import { sanitizeColor } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import type { MeasureOption } from './boxCountOptions';
import { DemoPanel, Segmented } from './shared';
import { useOpenInStudio } from './hooks';

const RESOLUTIONS = ['256', '512', '1024', '2048'] as const;
const FIT_MIN = ['auto', '2', '4', '8'] as const;

export default function BoxCountDemo({ options, title }: { options: MeasureOption[]; title: string }) {
  const { t, label, spec } = useFF();
  const navigate = useNavigate();
  const openInStudio = useOpenInStudio();
  const [id, setId] = useState(options[0].id);
  const [res, setRes] = useState<(typeof RESOLUTIONS)[number]>('1024');
  const [fitMin, setFitMin] = useState<(typeof FIT_MIN)[number]>('auto');
  const [result, setResult] = useState<MeasureResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const opt = options.find((o) => o.id === id) || options[0];
  const fam = spec(opt.params.fractal);
  const theory = opt.target === 'boundary' ? fam?.dimension?.boundary : fam?.dimension?.set;
  const color = sanitizeColor({ palette: opt.palette });

  useEffect(() => () => ctrl.current?.abort(), []);

  const run = async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setRunning(true);
    setError(null);
    setResult(null);
    const n = Number(res);
    try {
      const body: Record<string, unknown> = { ...opt.params, width: n, height: n, target: opt.target };
      if (fitMin !== 'auto') body.fit_min = Number(fitMin);
      setResult(await api.measure(body, c.signal));
    } catch (e) {
      if (!isAbort(e)) setError(errorText(e));
    } finally {
      if (ctrl.current === c) setRunning(false);
    }
  };
  const stop = () => {
    ctrl.current?.abort();
    setRunning(false);
  };

  return (
    <DemoPanel
      title={title}
      onOpen={() => openInStudio(opt.params, color)}
      actions={
        <Button size="xs" variant="ghost" icon={Microscope} onClick={() => navigate('/research')}>
          {t('nav.research')}
        </Button>
      }
    >
      <div className="grid gap-2.5 md:grid-cols-[180px_minmax(0,1fr)]">
        <div className="space-y-2">
          <div className="border border-ff-line">
            {result?.mask_png ? (
              <img
                src={result.mask_png}
                alt={t('learn.box.mask')}
                className="block aspect-square w-full bg-black object-contain"
                style={{ imageRendering: 'pixelated' }}
              />
            ) : (
              <Thumb params={opt.params} color={color} width={180} height={180} />
            )}
          </div>
          <Segmented
            ariaLabel={t('common.family')}
            value={id}
            onChange={(v) => {
              setId(v);
              setResult(null);
            }}
            options={options.map((o) => ({ value: o.id, label: label(spec(o.params.fractal)?.name) || o.id }))}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <Field label={t('learn.box.resolution')}>
              <Select
                value={res}
                onChange={setRes}
                options={RESOLUTIONS.map((r) => ({ value: r, label: `${r}²` }))}
                ariaLabel={t('learn.box.resolution')}
              />
            </Field>
            <Field label={t('learn.box.fitMin')}>
              <Select
                value={fitMin}
                onChange={setFitMin}
                options={FIT_MIN.map((f) => ({ value: f, label: f === 'auto' ? t('learn.box.auto') : `${f} px` }))}
                ariaLabel={t('learn.box.fitMin')}
              />
            </Field>
          </div>
          <div className="flex items-center gap-1.5">
            {running ? (
              <Button variant="danger" icon={Square} onClick={stop} className="w-full">
                {t('common.stop')}
              </Button>
            ) : (
              <Button variant="primary" icon={Play} onClick={() => void run()} className="w-full">
                {t('learn.box.run')}
              </Button>
            )}
          </div>
          <div className="text-[10.5px] text-ff-mute">
            {t('learn.box.target')}: <span className="text-ff-dim">{t(`learn.box.target.${opt.target}`)}</span>
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          {error ? <Note tone="err">{error}</Note> : null}
          {running ? <span className="ff-pulse text-[11px] text-ff-mute">{t('learn.box.running')}</span> : null}
          {result ? (
            <>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                <Stat
                  label={t('learn.box.estimate')}
                  value={`${result.dimension.toFixed(3)} ± ${result.stderr.toFixed(3)}`}
                />
                <Stat
                  label={t('learn.box.theory')}
                  value={
                    theory !== undefined
                      ? theory.toFixed(3)
                      : result.reference
                        ? result.reference.value.toFixed(3)
                        : '—'
                  }
                />
                <Stat label="R²" value={result.r_squared.toFixed(4)} tone={result.r_squared > 0.99 ? 'ok' : 'warn'} />
                <Stat label="95% CI" value={`${result.ci95[0].toFixed(2)}–${result.ci95[1].toFixed(2)}`} />
              </div>
              {theory !== undefined ? (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-ff-dim">
                  <Chip tone={Math.abs(result.dimension - theory) < 0.05 ? 'ok' : 'warn'}>
                    Δ = {(result.dimension - theory >= 0 ? '+' : '') + (result.dimension - theory).toFixed(3)}
                  </Chip>
                  {fam?.dimension?.formula ? <span className="font-mono">{fam.dimension.formula}</span> : null}
                  {result.fit_range ? (
                    <span className="text-ff-mute">
                      {t('learn.box.fitRange', { a: result.fit_range[0], b: result.fit_range[1] })}
                    </span>
                  ) : null}
                  {result.elapsed_ms !== undefined ? (
                    <span className="text-ff-mute">· {Math.round(result.elapsed_ms)} ms</span>
                  ) : null}
                </div>
              ) : (
                <Note>{t('learn.box.noTheory')}</Note>
              )}
              {result.warnings.map((w) => (
                <Note key={w} tone="warn">
                  {w}
                </Note>
              ))}
              <LogLog result={result} />
              <div className="ff-scroll max-h-[190px] overflow-y-auto border border-ff-line">
                <table className="ff-table">
                  <thead>
                    <tr>
                      <th className="num">s, px</th>
                      <th className="num">N(s)</th>
                      <th className="num">log(1/s)</th>
                      <th className="num">log N</th>
                      <th className="num">{t('learn.box.local')}</th>
                      <th>{t('learn.box.used')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr key={r.box_size} className={r.used_in_fit ? '' : 'opacity-50'}>
                        <td className="num font-mono">{r.box_size}</td>
                        <td className="num font-mono">{r.count}</td>
                        <td className="num font-mono">{r.log_inv_size.toFixed(3)}</td>
                        <td className="num font-mono">{r.log_count.toFixed(3)}</td>
                        <td className="num font-mono">{r.local_slope === null ? '—' : r.local_slope.toFixed(3)}</td>
                        <td>{r.used_in_fit ? '✓' : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : !running && !error ? (
            <Note>{t('learn.box.idle')}</Note>
          ) : null}
          <p className="text-[10.5px] leading-relaxed text-ff-mute">{t('learn.box.caveat')}</p>
        </div>
      </div>
    </DemoPanel>
  );
}

function LogLog({ result }: { result: MeasureResult }) {
  const { t } = useFF();
  const rows = result.rows;
  if (rows.length < 2) return null;
  const W = 420;
  const H = 150;
  const pad = { l: 34, r: 8, t: 8, b: 22 };
  const xs = rows.map((r) => r.log_inv_size);
  const ys = rows.map((r) => r.log_count);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs);
  const y0 = Math.min(...ys, result.intercept + result.dimension * x0),
    y1 = Math.max(...ys, result.intercept + result.dimension * x1);
  const sx = (x: number) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (y: number) => H - pad.b - ((y - y0) / (y1 - y0 || 1)) * (H - pad.t - pad.b);
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full border border-ff-line bg-ff-bg"
      role="img"
      aria-label={t('learn.box.plot')}
    >
      <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="rgb(var(--ff-line))" />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={H - pad.b} stroke="rgb(var(--ff-line))" />
      <line
        x1={sx(x0)}
        y1={sy(result.intercept + result.dimension * x0)}
        x2={sx(x1)}
        y2={sy(result.intercept + result.dimension * x1)}
        stroke="rgb(var(--ff-accent))"
        strokeWidth={1.4}
        strokeDasharray="5 3"
      />
      {rows.map((r) => (
        <circle
          key={r.box_size}
          cx={sx(r.log_inv_size)}
          cy={sy(r.log_count)}
          r={3}
          fill={r.used_in_fit ? 'rgb(var(--ff-cyan))' : 'transparent'}
          stroke="rgb(var(--ff-cyan))"
        />
      ))}
      <text x={W - pad.r} y={H - 6} textAnchor="end" fontSize={9.5} fill="rgb(var(--ff-mute))" fontFamily="monospace">
        log(1/s)
      </text>
      <text x={4} y={pad.t + 8} fontSize={9.5} fill="rgb(var(--ff-mute))" fontFamily="monospace">
        log N
      </text>
      <text x={pad.l + 6} y={pad.t + 20} fontSize={10} fill="rgb(var(--ff-accent))" fontFamily="monospace">
        D ≈ {result.dimension.toFixed(3)}
      </text>
    </svg>
  );
}
