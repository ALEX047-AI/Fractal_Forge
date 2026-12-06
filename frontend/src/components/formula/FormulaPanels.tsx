/** Inspector sections of the Formula Lab: analysis, parameters, library, reference. */
import { useState } from 'react';
import { BookOpen, Cpu, Plus, Search, ShieldCheck, Sigma, Trash2 } from 'lucide-react';
import type { FormulaAnalysis, FormulaExample, SavedFormula } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, Chip, IconButton, KeyValue, Note, NumberInput, SectionTitle, TextInput } from '../ui';
import { cn } from '../../lib/cn';
import { MAX_PARAMS, filterExamples, groupExamples, paramNameError } from './formulaText';

export type FormulaParamMap = Record<string, [number, number]>;

// ------------------------------------------------------------------ analysis

export function AnalysisView({ analysis }: { analysis: FormulaAnalysis | null }) {
  const { t } = useFF();
  if (!analysis?.ok) {
    return <p className="text-[11px] text-ff-mute">{t('flab.none')}</p>;
  }
  return (
    <div className="space-y-1.5">
      <div>
        <span className="text-[10.5px] text-ff-mute">{t('flab.canonical')}</span>
        <div className="mt-0.5 break-all border border-ff-line bg-ff-bg/70 px-2 py-1 font-mono text-[11.5px] text-ff-cyan">
          {analysis.canonical}
        </div>
      </div>
      <KeyValue
        label={t('flab.variables')}
        mono={false}
        value={
          <span className="flex flex-wrap justify-end gap-1">
            {(analysis.variables || []).length
              ? (analysis.variables || []).map((v) => (
                  <Chip key={v} tone="accent">
                    {v}
                  </Chip>
                ))
              : t('flab.none')}
          </span>
        }
      />
      <KeyValue
        label={t('flab.functions')}
        mono={false}
        value={
          <span className="flex flex-wrap justify-end gap-1">
            {(analysis.functions || []).length
              ? (analysis.functions || []).map((v) => (
                  <Chip key={v} tone="cyan">
                    {v}
                  </Chip>
                ))
              : t('flab.none')}
          </span>
        }
      />
      <KeyValue label={t('flab.nodes')} value={analysis.nodes ?? '—'} />
      <KeyValue
        label={t('flab.degree')}
        value={
          analysis.degree === null || analysis.degree === undefined
            ? t('flab.degreeNone')
            : Number(analysis.degree.toFixed(4))
        }
      />
      {(analysis.warnings || []).length ? (
        <Note tone="warn">
          <ul className="space-y-0.5">
            {(analysis.warnings || []).map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Note>
      ) : null}
      {(analysis.unused_params || []).length ? (
        <Note tone="info">{t('flab.unused', { list: (analysis.unused_params || []).join(', ') })}</Note>
      ) : null}
      {analysis.degree === null || analysis.degree === undefined || analysis.degree <= 1 ? (
        <p className="text-[10px] leading-relaxed text-ff-mute">{t('flab.smoothNote')}</p>
      ) : null}
    </div>
  );
}

// ------------------------------------------------------------------ parameters

export function ParamsEditor({
  params,
  onChange,
  reserved,
  unused
}: {
  params: FormulaParamMap;
  onChange: (p: FormulaParamMap) => void;
  reserved: string[];
  unused: string[];
}) {
  const { t } = useFF();
  const [draft, setDraft] = useState('');
  const names = Object.keys(params);
  const candidate = draft.trim();
  const err = candidate ? paramNameError(candidate, names, reserved) : null;

  const add = () => {
    if (!candidate || paramNameError(candidate, names, reserved)) return;
    onChange({ ...params, [candidate]: [0, 0] });
    setDraft('');
  };
  const set = (name: string, k: 0 | 1, v: number) => {
    const cur = params[name];
    const next: [number, number] = k === 0 ? [v, cur[1]] : [cur[0], v];
    onChange({ ...params, [name]: next });
  };
  const remove = (name: string) => {
    onChange(Object.fromEntries(Object.entries(params).filter(([k]) => k !== name)));
  };

  return (
    <div className="space-y-2">
      <p className="text-[10.5px] leading-relaxed text-ff-mute">{t('flab.paramsHint')}</p>
      {names.length === 0 ? (
        <p className="text-[10.5px] italic text-ff-mute">{t('flab.paramsEmpty')}</p>
      ) : (
        <div className="space-y-1">
          <div className="grid grid-cols-[64px_1fr_1fr_28px] gap-1 text-[9.5px] uppercase tracking-[0.06em] text-ff-mute">
            <span>{t('flab.param.name')}</span>
            <span>{t('flab.param.re')}</span>
            <span>{t('flab.param.im')}</span>
            <span />
          </div>
          {names.map((n) => (
            <div key={n} className="grid grid-cols-[64px_1fr_1fr_28px] items-center gap-1">
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-mono text-[11.5px] text-ff-ok" title={n}>
                  {n}
                </span>
                {unused.includes(n) ? <span className="text-[9px] text-ff-warn">{t('flab.param.unused')}</span> : null}
              </span>
              <NumberInput
                value={params[n][0]}
                step={0.01}
                min={-1000}
                max={1000}
                onChange={(v) => set(n, 0, v)}
                ariaLabel={`${n} Re`}
              />
              <NumberInput
                value={params[n][1]}
                step={0.01}
                min={-1000}
                max={1000}
                onChange={(v) => set(n, 1, v)}
                ariaLabel={`${n} Im`}
              />
              <IconButton
                icon={Trash2}
                label={t('flab.param.remove', { name: n })}
                onClick={() => remove(n)}
                size={12}
                className="hover:text-ff-err"
              />
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-1">
        <TextInput
          mono
          value={draft}
          maxLength={16}
          placeholder="a"
          aria-label={t('flab.param.name')}
          aria-invalid={!!err}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          className={cn(err && 'border-ff-err/70')}
          disabled={names.length >= MAX_PARAMS}
        />
        <Button
          size="sm"
          icon={Plus}
          onClick={add}
          disabled={!candidate || !!err}
          title={
            names.length >= MAX_PARAMS
              ? t('flab.param.errLimit')
              : err
                ? t(err)
                : !candidate
                  ? t('flab.param.errEmpty')
                  : undefined
          }
        >
          {t('flab.param.add')}
        </Button>
      </div>
      {err ? <p className="text-[10.5px] text-ff-err">{t(err)}</p> : null}
      {names.length >= MAX_PARAMS ? <p className="text-[10.5px] text-ff-mute">{t('flab.param.errLimit')}</p> : null}
    </div>
  );
}

// ------------------------------------------------------------------ library

export function FormulaLibrary({
  examples,
  saved,
  onExample,
  onSaved,
  onDelete,
  activeExample
}: {
  examples: FormulaExample[] | null;
  saved: SavedFormula[];
  onExample: (e: FormulaExample) => void;
  onSaved: (f: SavedFormula) => void;
  onDelete: (f: SavedFormula) => void;
  activeExample: string | null;
}) {
  const { t, label } = useFF();
  const [query, setQuery] = useState('');
  const groups = examples ? groupExamples(filterExamples(examples, query)) : [];
  const familyLabel = (f: string) => {
    const key = `flab.family.${f}`;
    const txt = t(key);
    return txt === key ? f : txt;
  };
  return (
    <div className="space-y-3">
      <div>
        <SectionTitle right={examples ? <Chip>{examples.length}</Chip> : null}>{t('flab.examples')}</SectionTitle>
        <p className="mb-1.5 text-[10.5px] text-ff-mute">{t('flab.examplesHint')}</p>
        {!examples ? (
          <p className="text-[11px] text-ff-mute">{t('flab.loadingCatalog')}</p>
        ) : (
          <>
            <div className="relative mb-1.5">
              <Search
                size={11}
                className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-ff-mute"
                aria-hidden
              />
              <TextInput
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('flab.searchExamples')}
                aria-label={t('flab.searchExamples')}
                className="pl-5"
              />
            </div>
            {groups.length === 0 ? (
              <p className="text-[10.5px] italic text-ff-mute">{t('flab.noExamplesFound')}</p>
            ) : null}
            <div className="space-y-2">
              {groups.map((g) => (
                <div key={g.family}>
                  <div className="mb-0.5 flex items-center justify-between text-[9.5px] uppercase tracking-[0.06em] text-ff-mute">
                    <span>{familyLabel(g.family)}</span>
                    <span>{g.items.length}</span>
                  </div>
                  <div className="border border-ff-line">
                    {g.items.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        onClick={() => onExample(e)}
                        title={t('flab.load', { name: label(e.name) })}
                        className={cn(
                          'flex w-full flex-col gap-0.5 border-b border-ff-line/50 px-2 py-1.5 text-left last:border-0',
                          activeExample === e.id ? 'bg-ff-accent/10' : 'hover:bg-ff-raise'
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[11.5px] text-ff-ink">{label(e.name)}</span>
                          <span className="shrink-0 text-[9.5px] uppercase text-ff-mute">
                            {t(`flab.modeShort.${e.mode}`)}
                          </span>
                        </span>
                        <span className="truncate font-mono text-[10px] text-ff-cyan/90">{e.formula}</span>
                        {e.description ? (
                          <span className="line-clamp-3 text-[10px] leading-snug text-ff-dim">
                            {label(e.description)}
                          </span>
                        ) : null}
                        {Object.keys(e.params).length ? (
                          <span className="font-mono text-[9.5px] text-ff-ok">
                            {Object.entries(e.params)
                              .map(
                                ([k, v]) => `${k} = ${v[0]}${v[1] ? `${v[1] < 0 ? '−' : '+'}${Math.abs(v[1])}i` : ''}`
                              )
                              .join(', ')}
                          </span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      <div>
        <SectionTitle right={<Chip tone="cyan">{saved.length}</Chip>}>{t('flab.saved')}</SectionTitle>
        {saved.length === 0 ? (
          <p className="text-[10.5px] leading-relaxed text-ff-mute">{t('flab.savedEmpty')}</p>
        ) : (
          <div className="border border-ff-line">
            {saved.map((f) => (
              <div
                key={f.id}
                className="group flex items-stretch border-b border-ff-line/50 last:border-0 hover:bg-ff-raise"
              >
                <button
                  type="button"
                  onClick={() => onSaved(f)}
                  title={t('flab.load', { name: f.name })}
                  className="min-w-0 flex-1 px-2 py-1.5 text-left"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[11.5px] text-ff-ink">{f.name}</span>
                    <span className="shrink-0 text-[9.5px] uppercase text-ff-mute">
                      {t(`flab.modeShort.${f.mode}`)}
                    </span>
                  </span>
                  <span className="block truncate font-mono text-[10px] text-ff-cyan/90">{f.formula}</span>
                </button>
                <IconButton
                  icon={Trash2}
                  label={t('common.delete')}
                  onClick={() => onDelete(f)}
                  size={12}
                  className="my-auto mr-1 shrink-0 hover:text-ff-err"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ reference

/** Complex-number facts shown in the reference; each expression is valid formula syntax. */
const COMPLEX_FACTS: [string, string][] = [
  ['re(z) + im(z)*i', 'parts'],
  ['abs(z)^2', 'modulus'],
  ['z*conj(z)', 'normSquared'],
  ['abs(z)*exp(arg(z)*i)', 'polar'],
  ['exp(pi*i)', 'euler'],
  ['log(z)', 'log'],
  ['sqrt(z)', 'sqrt'],
  ['z^3', 'intPower'],
  ['z^2.5', 'realPower'],
  ['recip(z)', 'recip'],
  ['(abs(re(z)) + abs(im(z))*i)^2', 'folding']
];

export function FormulaReference({
  functions,
  constants,
  variables,
  onInsert
}: {
  functions: string[];
  constants: string[];
  variables: string[];
  onInsert: (text: string, caretBack?: number) => void;
}) {
  const { t } = useFF();
  const row = (name: string, desc: string, insert: string, back = 0, cls = 'text-ff-cyan') => (
    <button
      key={name}
      type="button"
      onClick={() => onInsert(insert, back)}
      title={t('flab.ref.insert', { text: insert })}
      className="flex w-full items-baseline gap-2 border-b border-ff-line/40 px-1.5 py-1 text-left last:border-0 hover:bg-ff-raise"
    >
      <span className={cn('w-[64px] shrink-0 font-mono text-[11.5px]', cls)}>{name}</span>
      <span className="min-w-0 flex-1 text-[10.5px] text-ff-dim">{desc}</span>
    </button>
  );
  const fnDesc = (f: string) => {
    const key = `flab.fn.${f}`;
    const txt = t(key);
    return txt === key ? '' : txt;
  };
  return (
    <div className="space-y-3">
      <div>
        <SectionTitle right={<BookOpen size={12} className="text-ff-mute" />}>{t('flab.ref.syntax')}</SectionTitle>
        <ul className="space-y-1 text-[10.5px] leading-relaxed text-ff-dim">
          <li>{t('flab.ref.ops')}</li>
          <li>{t('flab.ref.precedence')}</li>
          <li>{t('flab.ref.numbers')}</li>
          <li>{t('flab.ref.implicit')}</li>
          <li>{t('flab.ref.unicode')}</li>
        </ul>
        <div className="mt-1.5 space-y-0.5 border border-ff-line bg-ff-bg/70 p-2 font-mono text-[10.5px] text-ff-mute">
          <div>z^2 + c</div>
          <div>z^3 - 0.5i*z + c</div>
          <div>c*sin(z)</div>
          <div>pow(z, 2.5) + c</div>
          <div>(z^2 + c - 1)/(2*z + c - 2)</div>
        </div>
      </div>
      <div>
        <SectionTitle>{t('flab.ref.variables')}</SectionTitle>
        <div className="border border-ff-line">
          {variables.map((v) => row(v, t(`flab.var.${v}`), v, 0, 'text-ff-accent'))}
        </div>
      </div>
      <div>
        <SectionTitle>{t('flab.ref.constants')}</SectionTitle>
        <div className="border border-ff-line">
          {constants.map((v) => row(v, t(`flab.const.${v}`), v, 0, 'text-ff-warn'))}
        </div>
      </div>
      <div>
        <SectionTitle>{t('flab.ref.functions')}</SectionTitle>
        <div className="border border-ff-line">
          {functions.map((f) =>
            row(
              f === 'pow' ? 'pow(a, b)' : `${f}(z)`,
              fnDesc(f),
              f === 'pow' ? 'pow(, )' : `${f}()`,
              f === 'pow' ? 3 : 1
            )
          )}
        </div>
      </div>
      <div>
        <SectionTitle right={<Sigma size={12} className="text-ff-mute" />}>{t('flab.ref.complex')}</SectionTitle>
        <p className="mb-1 text-[10.5px] leading-relaxed text-ff-mute">{t('flab.ref.complexHint')}</p>
        <div className="border border-ff-line" data-testid="complex-cheatsheet">
          {COMPLEX_FACTS.map(([expr, key]) => (
            <button
              key={key}
              type="button"
              onClick={() => onInsert(expr)}
              title={t('flab.ref.insert', { text: expr })}
              className="flex w-full flex-col gap-0.5 border-b border-ff-line/40 px-1.5 py-1 text-left last:border-0 hover:bg-ff-raise"
            >
              <span className="font-mono text-[11px] text-ff-cyan">{expr}</span>
              <span className="text-[10px] leading-snug text-ff-dim">{t(`flab.cx.${key}`)}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        <SectionTitle right={<Cpu size={12} className="text-ff-mute" />}>{t('flab.ref.engines')}</SectionTitle>
        <ul className="space-y-1 text-[10.5px] leading-relaxed text-ff-dim">
          <li>{t('flab.ref.engineJit')}</li>
          <li>{t('flab.ref.engineNumpy')}</li>
          <li>{t('flab.ref.engineExact')}</li>
        </ul>
      </div>
      <Note tone="ok">
        <span className="flex items-start gap-1.5">
          <ShieldCheck size={12} className="mt-[2px] shrink-0" />
          {t('flab.ref.safe')}
        </span>
      </Note>
    </div>
  );
}
