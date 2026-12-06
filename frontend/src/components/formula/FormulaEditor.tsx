/**
 * Monospace formula editor with server-side validation feedback:
 * token colouring (display only), the offending character highlighted with a
 * caret marker under it, and quick fixes (jump to error, add unknown name as a parameter).
 */
import React from 'react';
import { CircleAlert, CircleCheck, Loader2, LocateFixed, Plus, Wand2 } from 'lucide-react';
import type { FormulaAnalysis } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, inputBase } from '../ui';
import { cn } from '../../lib/cn';
import {
  PARAM_NAME,
  implicitMultiplicationFix,
  replaceIdentifierAt,
  sourceIndex,
  suggestNames,
  tokenize,
  unknownName,
  type TokenKind
} from './formulaText';

export const MAX_FORMULA_LENGTH = 300;

const KIND_CLASS: Record<TokenKind, string> = {
  var: 'text-ff-accent',
  param: 'text-ff-ok',
  fn: 'text-ff-cyan',
  const: 'text-ff-warn',
  num: 'text-ff-warn',
  op: 'text-ff-dim',
  paren: 'text-ff-mute',
  space: '',
  other: 'text-ff-err'
};

interface Props {
  value: string;
  onChange: (v: string) => void;
  analysis: FormulaAnalysis | null;
  checking: boolean;
  requestError: string | null;
  vocab: { functions: string[]; constants: string[]; variables: string[]; params: string[] };
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onAddParam?: (name: string) => void;
  canAddParam: (name: string) => boolean;
}

export default function FormulaEditor({
  value,
  onChange,
  analysis,
  checking,
  requestError,
  vocab,
  textareaRef,
  onAddParam,
  canAddParam
}: Props) {
  const { t } = useFF();
  const error = analysis && !analysis.ok ? analysis.error || '' : null;
  const errIndex = error !== null ? sourceIndex(value, analysis?.position) : null;
  const unknown = unknownName(analysis, value, 'formula_unknown_variable');
  const unknownFn = unknownName(analysis, value, 'formula_unknown_function');
  // "did you mean" candidates: functions for an unknown call, names usable as values otherwise
  const suggestions =
    errIndex === null
      ? []
      : unknownFn
        ? suggestNames(unknownFn, vocab.functions)
        : unknown
          ? suggestNames(unknown, [...vocab.variables, ...vocab.constants, ...vocab.params])
          : [];
  const badName = unknownFn ?? unknown;
  const fixes = suggestions
    .map((s) => ({
      name: s,
      text: errIndex !== null && badName ? replaceIdentifierAt(value, errIndex, badName, s) : null
    }))
    .filter((f): f is { name: string; text: string } => f.text !== null);
  const multFix = error !== null && !badName ? implicitMultiplicationFix(value, errIndex) : null;
  const tokens = tokenize(value, vocab.functions, vocab.constants, vocab.variables, vocab.params);

  // split tokens so that exactly the character at errIndex can be highlighted
  const pieces: { text: string; cls: string; err?: boolean }[] = [];
  let at = 0;
  for (const tok of tokens) {
    const end = at + tok.text.length;
    const cls = KIND_CLASS[tok.kind];
    // newlines/tabs are shown as single spaces so the caret line stays aligned
    const text = tok.kind === 'space' ? tok.text.replace(/\s/g, ' ') : tok.text;
    if (errIndex !== null && errIndex >= at && errIndex < end) {
      const k = errIndex - at;
      if (k > 0) pieces.push({ text: text.slice(0, k), cls });
      pieces.push({ text: text.slice(k, k + 1), cls, err: true });
      if (k + 1 < text.length) pieces.push({ text: text.slice(k + 1), cls });
    } else pieces.push({ text, cls });
    at = end;
  }
  const errAtEnd = errIndex !== null && errIndex >= value.length;

  const gotoError = () => {
    const el = textareaRef.current;
    if (!el || errIndex === null) return;
    el.focus();
    el.setSelectionRange(errIndex, Math.min(value.length, errIndex + 1));
  };

  const tooLong = value.length > MAX_FORMULA_LENGTH;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{t('flab.editor')}</span>
        <span className={cn('font-mono text-[10px]', tooLong ? 'text-ff-err' : 'text-ff-mute')}>
          {t('flab.chars', { n: value.length, max: MAX_FORMULA_LENGTH })}
        </span>
      </div>
      <textarea
        ref={textareaRef}
        rows={3}
        value={value}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label={t('flab.editorAria')}
        aria-invalid={error !== null}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          inputBase,
          'min-h-[64px] resize-y font-mono text-[13px] leading-5',
          error !== null && 'border-ff-err/60'
        )}
      />

      {/* token view with error marker */}
      <div className="ff-scroll overflow-x-auto border border-ff-line bg-ff-bg/70 px-2 py-1">
        <pre className="font-mono text-[12px] leading-5" aria-label={t('flab.highlighted')}>
          {pieces.map((p, i) => (
            <span
              key={i}
              className={cn(
                p.cls,
                p.err && 'rounded-[2px] bg-ff-err/35 text-ff-ink underline decoration-ff-err decoration-wavy'
              )}
            >
              {p.text}
            </span>
          ))}
          {errAtEnd ? <span className="rounded-[2px] bg-ff-err/35"> </span> : null}
          {value.length === 0 && !errAtEnd ? <span className="text-ff-mute"> </span> : null}
          {errIndex !== null ? (
            <>
              {'\n'}
              <span className="text-ff-err">{`${' '.repeat(errIndex)}^`}</span>
            </>
          ) : null}
        </pre>
      </div>

      {/* status */}
      {checking ? (
        <div className="flex items-center gap-1.5 text-[11px] text-ff-cyan">
          <Loader2 size={12} className="animate-spin" /> {t('flab.status.checking')}
        </div>
      ) : requestError ? (
        <div
          role="alert"
          className="flex items-start gap-1.5 border border-ff-err/40 bg-ff-err/10 px-2 py-1.5 text-[11px] text-ff-err"
        >
          <CircleAlert size={12} className="mt-[2px] shrink-0" /> {t('flab.requestFailed', { msg: requestError })}
        </div>
      ) : error !== null ? (
        <div
          role="alert"
          className="space-y-1.5 border border-ff-err/40 bg-ff-err/10 px-2 py-1.5 text-[11px] text-ff-err"
        >
          <div className="flex items-start gap-1.5">
            <CircleAlert size={12} className="mt-[2px] shrink-0" />
            <span className="min-w-0 flex-1">
              {error}
              {errIndex !== null ? (
                <span className="ml-1 font-mono text-[10px] opacity-80">
                  ({t('flab.errorAt', { n: errIndex + 1 })})
                </span>
              ) : null}
            </span>
          </div>
          <div className="flex flex-wrap gap-1">
            {errIndex !== null ? (
              <Button size="xs" variant="ghost" icon={LocateFixed} onClick={gotoError}>
                {t('flab.gotoError')}
              </Button>
            ) : null}
            {unknown && onAddParam && PARAM_NAME.test(unknown) && canAddParam(unknown) ? (
              <Button size="xs" variant="ghost" icon={Plus} onClick={() => onAddParam(unknown)}>
                {t('flab.addParamFromError', { name: unknown })}
              </Button>
            ) : null}
            {multFix !== null ? (
              <Button size="xs" variant="ghost" icon={Wand2} title={multFix} onClick={() => onChange(multFix)}>
                {t('flab.fixImplicitMul')}
              </Button>
            ) : null}
          </div>
          {fixes.length ? (
            <div className="flex flex-wrap items-center gap-1 text-ff-dim" data-testid="formula-suggestions">
              <span>{t('flab.didYouMean')}</span>
              {fixes.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => onChange(f.text)}
                  title={t('flab.replaceWith', { a: badName ?? '', b: f.name })}
                  className="rounded-[3px] border border-ff-line bg-ff-bg px-1.5 font-mono text-[11px] text-ff-cyan hover:border-ff-accent/70"
                >
                  {f.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : analysis?.ok ? (
        <div className="flex items-center gap-1.5 text-[11px] text-ff-ok">
          <CircleCheck size={12} /> {t('flab.status.valid')}
        </div>
      ) : null}
    </div>
  );
}
