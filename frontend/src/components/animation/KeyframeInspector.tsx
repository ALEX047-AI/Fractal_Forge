/** Inspector for the selected keyframe and the list of all keyframes. */
import { Crosshair, RefreshCcw, Trash2, Upload } from 'lucide-react';
import type { Easing, FractalParams, Keyframe } from '../../api/types';
import { formatComplex, formatZoom } from '../../lib/view';
import Thumb from '../Thumb';
import { Button, cn, KeyValue, NumberInput, SectionTitle } from '../ui';
import EasingCurve from './EasingCurve';
import { EASINGS, formatTime } from './timelineMath';

type T = (k: string, v?: Record<string, string | number>) => string;

interface Props {
  keyframes: Keyframe[];
  selected: number;
  t: T;
  fractalName: (id: string | undefined) => string;
  onSelect: (i: number) => void;
  onTime: (i: number, time: number) => void;
  onEasing: (i: number, e: Easing) => void;
  onApply: (i: number) => void;
  onUpdate: (i: number) => void;
  onDelete: (i: number) => void;
}

export function paramsSummary(p: Partial<FractalParams>, t: T, fractalName: (id: string | undefined) => string) {
  const rows: [string, string][] = [[t('anim.p.fractal'), fractalName(p.fractal)]];
  if (typeof p.center_x === 'number' && typeof p.center_y === 'number') rows.push([t('anim.p.center'), formatComplex(p.center_x, p.center_y, 8)]);
  if (typeof p.span === 'number') rows.push([t('anim.p.span'), `${p.span.toExponential(3)} · ${formatZoom(p.span)}`]);
  if (typeof p.max_iter === 'number') rows.push([t('anim.p.iter'), String(p.max_iter)]);
  if (typeof p.c_re === 'number' && typeof p.c_im === 'number' && ['julia', 'multijulia', 'phoenix', 'formula'].includes(String(p.fractal))) {
    rows.push(['c', formatComplex(p.c_re, p.c_im, 6)]);
  }
  if (typeof p.rotation === 'number' && p.rotation) rows.push([t('anim.p.rotation'), `${p.rotation.toFixed(2)}°`]);
  return rows;
}

export default function KeyframeInspector({ keyframes, selected, t, fractalName, onSelect, onTime, onEasing, onApply, onUpdate, onDelete }: Props) {
  const kf = selected >= 0 ? keyframes[selected] : undefined;
  return (
    <div className="divide-y divide-ff-line">
      <section className="px-2.5 py-2.5">
        <SectionTitle right={kf ? <span className="font-mono text-[10px] text-ff-mute">#{selected + 1}/{keyframes.length}</span> : null}>{t('anim.kf.title')}</SectionTitle>
        {!kf ? (
          <p className="text-[11px] leading-relaxed text-ff-mute">{t('anim.kf.none')}</p>
        ) : (
          <div className="space-y-2.5">
            <Thumb params={kf.params} color={kf.color} width={240} height={150} className="w-full border border-ff-line" alt={t('anim.kf.thumb')} />
            <label className="block">
              <span className="mb-1 block text-[10.5px] text-ff-mute">{t('anim.kf.time')}</span>
              <NumberInput ariaLabel={t('anim.kf.time')} value={kf.time} min={0} max={600} step={0.1} onChange={(v) => onTime(selected, v)} />
            </label>
            <div>
              <span className="mb-1 block text-[10.5px] text-ff-mute">{t('anim.kf.easing')}</span>
              <div role="radiogroup" aria-label={t('anim.kf.easing')} className="grid grid-cols-5 gap-1">
                {EASINGS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    role="radio"
                    aria-checked={kf.easing === e}
                    title={t(`anim.easingHint.${e}`)}
                    onClick={() => onEasing(selected, e)}
                    className={cn('flex flex-col items-center gap-0.5 border px-0.5 py-1 text-[9px] leading-tight transition-colors',
                      kf.easing === e ? 'border-ff-cyan/70 bg-ff-cyan/10 text-ff-ink' : 'border-ff-line text-ff-mute hover:text-ff-dim')}
                  >
                    <EasingCurve easing={e} width={30} height={20} />
                    <span className="w-full truncate text-center">{t(`anim.easing.${e}`)}</span>
                  </button>
                ))}
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-ff-mute">{selected === 0 ? t('anim.kf.easingFirst') : t('anim.kf.easingNote')}</p>
            </div>
            <div>
              {paramsSummary(kf.params, t, fractalName).map(([k, v]) => <KeyValue key={k} label={k} value={v} />)}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <Button size="xs" icon={Upload} onClick={() => onApply(selected)} title={t('anim.kf.applyHint')}>{t('anim.kf.apply')}</Button>
              <Button size="xs" icon={RefreshCcw} onClick={() => onUpdate(selected)} title={t('anim.kf.updateHint')}>{t('anim.kf.update')}</Button>
              <Button size="xs" variant="danger" icon={Trash2} className="col-span-2" onClick={() => onDelete(selected)}>{t('anim.kf.delete')}</Button>
            </div>
          </div>
        )}
      </section>

      <section className="px-2.5 py-2.5">
        <SectionTitle>{t('anim.kf.list')}</SectionTitle>
        {keyframes.length ? (
          <ul className="space-y-px">
            {keyframes.map((k, i) => (
              <li key={`${i}-${k.time}`}>
                <button
                  type="button"
                  onClick={() => onSelect(i)}
                  className={cn('flex w-full items-center gap-2 px-1.5 py-1 text-left text-[11px] transition-colors',
                    i === selected ? 'bg-ff-accent/15 text-ff-ink' : 'text-ff-dim hover:bg-ff-raise')}
                >
                  <Crosshair size={10} className="shrink-0 text-ff-accent" aria-hidden />
                  <span className="w-[64px] font-mono tabular-nums">{formatTime(k.time, 3)}</span>
                  <EasingCurve easing={k.easing} width={22} height={14} />
                  <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-ff-mute">
                    {typeof k.params.span === 'number' ? formatZoom(k.params.span) : '—'} · {fractalName(k.params.fractal)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-ff-mute">{t('anim.kf.listEmpty')}</p>
        )}
      </section>
    </div>
  );
}
