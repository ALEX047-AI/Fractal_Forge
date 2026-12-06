/** Research Lab · Sensitivity: dimension estimate as a function of one numeric parameter. */
import { useEffect, useMemo, useState } from 'react';
import { Play, SlidersHorizontal } from 'lucide-react';
import { api } from '../../api/client';
import type { FractalParams, ResearchTarget } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, EmptyState, Field, NumberInput, Note, Select } from '../ui';
import { INTEGER_PARAMS, SENSITIVITY_PARAMS, linspace, type SensitivityParam, type SensitivityResult } from './lib';
import { ConfigSection, Hint, JobBar, Methodology, SourceField, TargetField, Workspace } from './parts';
import { useSourceParams, type SourceId } from './hooks';
import StudyActions from './StudyActions';
import { useJob } from './useJob';
import { SensitivityView } from './views';

/** Reasonable default sweep around the current value of a parameter. */
function defaultRange(name: SensitivityParam, p: FractalParams): [number, number] {
  const v = Number(p[name as keyof FractalParams]);
  switch (name) {
    case 'max_iter':
      return [Math.max(10, Math.round(v / 4)), Math.min(20000, Math.max(20, v * 2))];
    case 'escape_radius':
      return [2, 16];
    case 'power':
      return [2, 6];
    case 'newton_degree':
      return [3, 8];
    case 'depth':
      return [2, 9];
    case 'points':
      return [100000, 1000000];
    case 'span':
      return [+(v * 0.5).toPrecision(6), +(v * 1.5).toPrecision(6)];
    default:
      return [+(v - 0.05).toPrecision(8), +(v + 0.05).toPrecision(8)];
  }
}

const LIMITS: Partial<Record<SensitivityParam, [number, number]>> = {
  max_iter: [1, 20000],
  escape_radius: [2, 1e6],
  power: [1.1, 16],
  newton_degree: [2, 12],
  depth: [0, 24],
  points: [1000, 5_000_000],
  span: [1e-12, 1e6],
  phoenix_re: [-10, 10],
  phoenix_im: [-10, 10],
  relax_re: [-4, 4],
  relax_im: [-4, 4]
};

export default function SensitivityTab() {
  const { t, label, spec } = useFF();
  const [source, setSource] = useState<SourceId>('studio');
  const [target, setTarget] = useState<ResearchTarget>('boundary');
  const params = useSourceParams(source);
  const [parameter, setParameter] = useState<SensitivityParam>('max_iter');
  const [from, setFrom] = useState(() => defaultRange('max_iter', params)[0]);
  const [to, setTo] = useState(() => defaultRange('max_iter', params)[1]);
  const [steps, setSteps] = useState(8);
  const [size, setSize] = useState(512);
  const [run, setRun] = useState<{ body: Record<string, unknown>; name: string } | null>(null);
  const [result, setResult] = useState<SensitivityResult | null>(null);
  const job = useJob<SensitivityResult>();

  const choose = (p: SensitivityParam) => {
    setParameter(p);
    const [a, b] = defaultRange(p, params);
    setFrom(a);
    setTo(b);
  };
  // re-centre the sweep when the measured object changes
  useEffect(() => {
    const [a, b] = defaultRange(parameter, params);
    setFrom(a);
    setTo(b);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, params.fractal]);

  const integer = INTEGER_PARAMS.has(parameter);
  const values = useMemo(() => linspace(from, to, steps, integer), [from, to, steps, integer]);
  const lim = LIMITS[parameter];
  const outOfRange = lim ? values.some((v) => v < lim[0] || v > lim[1]) : false;
  const fam = spec(params.fractal);
  const used = parameter === 'span' || parameter === 'max_iter' || !!fam?.params.some((p) => p.key === parameter);
  const err =
    from === to
      ? t('research.sens.sameBounds')
      : values.length < 2
        ? t('research.sens.tooFewValues')
        : outOfRange && lim
          ? t('research.sens.outOfRange', { lo: lim[0], hi: lim[1] })
          : null;

  const start = async () => {
    const body = { kind: 'sensitivity', params, target, parameter, values, size };
    const name = `${t('research.tab.sensitivity')} · ${label(fam?.name) || params.fractal} · ${parameter}`;
    const final = await job.run(() => api.researchJob(body));
    if (final?.status === 'completed' && final.result) {
      setResult(final.result);
      setRun({ body, name });
    }
  };

  const config = (
    <>
      <ConfigSection title={t('research.cfg.object')}>
        <SourceField value={source} onChange={setSource} />
        <TargetField value={target} onChange={setTarget} />
      </ConfigSection>
      <ConfigSection title={t('research.sens.sweep')}>
        <Field label={t('research.sens.parameter')}>
          <Select
            value={parameter}
            onChange={choose}
            ariaLabel={t('research.sens.parameter')}
            options={SENSITIVITY_PARAMS.map((p) => ({
              value: p,
              label: `${p}  (${t('research.sens.current')} ${+Number(params[p as keyof FractalParams]).toPrecision(6)})`
            }))}
          />
        </Field>
        {!used ? <Note tone="warn">{t('research.sens.unused', { p: parameter, f: params.fractal })}</Note> : null}
        <div className="grid grid-cols-3 gap-1.5">
          <Field label={t('research.sens.from')}>
            <NumberInput
              value={from}
              onChange={setFrom}
              integer={integer}
              step={integer ? 1 : 0.01}
              ariaLabel={t('research.sens.from')}
            />
          </Field>
          <Field label={t('research.sens.to')}>
            <NumberInput
              value={to}
              onChange={setTo}
              integer={integer}
              step={integer ? 1 : 0.01}
              ariaLabel={t('research.sens.to')}
            />
          </Field>
          <Field label={t('research.sens.steps')} hint="2–40">
            <NumberInput
              value={steps}
              onChange={setSteps}
              min={2}
              max={40}
              integer
              ariaLabel={t('research.sens.steps')}
            />
          </Field>
        </div>
        <div className="ff-scroll max-h-[64px] overflow-y-auto border border-ff-line bg-ff-bg px-1.5 py-1 font-mono text-[10px] leading-relaxed text-ff-dim">
          {values.map((v) => +v.toPrecision(8)).join(', ') || '—'}
        </div>
        <Hint>{t('research.sens.valuesHint', { n: values.length })}</Hint>
        <Field label={t('research.sens.size')} hint="64–2048">
          <NumberInput
            value={size}
            onChange={setSize}
            min={64}
            max={2048}
            integer
            step={64}
            ariaLabel={t('research.sens.size')}
          />
        </Field>
        {err ? <Note tone="err">{err}</Note> : null}
      </ConfigSection>
      <ConfigSection title={t('research.cfg.run')}>
        <Button
          variant="primary"
          size="md"
          className="w-full"
          icon={Play}
          onClick={start}
          disabled={job.running || !!err}
          title={err || undefined}
        >
          {t('research.runStudy')}
        </Button>
        <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      {result && run ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border border-ff-line bg-ff-panel px-2.5 py-1.5">
            <span className="text-[11.5px] text-ff-ink">{run.name}</span>
            <StudyActions result={result} body={run.body} name={run.name} />
          </div>
          <SensitivityView result={result} />
        </>
      ) : (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState
            icon={SlidersHorizontal}
            title={t('research.sens.emptyTitle')}
            description={t('research.sens.emptyText')}
          />
        </section>
      )}
      <Methodology extra={<li>{t('research.method.sensitivity')}</li>} />
    </Workspace>
  );
}
