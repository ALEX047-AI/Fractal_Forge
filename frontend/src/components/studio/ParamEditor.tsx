/** Generic editor for one catalogue parameter (ranges and defaults come from the backend registry). */
import { useState } from 'react';
import type { FractalParams, ParamSpec } from '../../api/types';
import { useFF } from '../../lib/store';
import { Field, NumberInput, Slider, TextInput, Toggle } from '../ui';

export default function ParamEditor({
  spec,
  params,
  onChange,
  onCommit
}: {
  spec: ParamSpec;
  params: FractalParams;
  onChange: (patch: Partial<FractalParams>, record: boolean) => void;
  onCommit: () => void;
}) {
  const { label } = useFF();
  const key = spec.key as keyof FractalParams;
  const value = params[key] as unknown;
  const name = label(spec.label);
  const [draft, setDraft] = useState<string | null>(null);

  if (spec.type === 'bool') {
    return (
      <div className="flex items-center justify-between py-0.5">
        <span className="text-[10.5px] uppercase tracking-[0.05em] text-ff-mute">{name}</span>
        <Toggle checked={Boolean(value)} label={name} onChange={(v) => onChange({ [key]: v }, true)} />
      </div>
    );
  }
  if (spec.type === 'string') {
    const re = spec.pattern ? new RegExp(spec.pattern) : null;
    const text = draft ?? (typeof value === 'string' ? value : '');
    const ok = !re || re.test(text);
    return (
      <Field label={name} hint={ok ? undefined : '✕'}>
        <TextInput
          mono
          value={text}
          aria-invalid={!ok}
          className={ok ? '' : 'border-ff-err/70 text-ff-err'}
          onChange={(e) => {
            setDraft(e.target.value);
            if (!re || re.test(e.target.value)) onChange({ [key]: e.target.value.toUpperCase() }, true);
          }}
          onBlur={() => setDraft(null)}
        />
      </Field>
    );
  }
  const num = Number(value);
  const integer = spec.type === 'int';
  const lo = spec.min ?? -1e6;
  const hi = spec.max ?? 1e6;
  // a slider is offered for parameters with a practical range
  const sliderHi = key === 'max_iter' ? Math.min(hi, 5000) : key === 'points' ? Math.min(hi, 4_000_000) : hi;
  const showSlider = hi - lo <= 1e7 && key !== 'seed' && key !== 'escape_radius';
  return (
    <Field label={name} hint={integer ? String(num) : num.toPrecision(6)}>
      <div className="space-y-1">
        {showSlider ? (
          <Slider
            label={name}
            value={Math.min(num, sliderHi)}
            min={lo}
            max={sliderHi}
            step={spec.step ?? (integer ? 1 : 0.001)}
            onChange={(v) => onChange({ [key]: integer ? Math.round(v) : v }, false)}
            onCommit={onCommit}
          />
        ) : null}
        <NumberInput
          ariaLabel={name}
          value={num}
          min={lo}
          max={hi}
          integer={integer}
          step={spec.step ?? (integer ? 1 : 0.01)}
          onChange={(v) => onChange({ [key]: v }, true)}
        />
      </div>
    </Field>
  );
}
