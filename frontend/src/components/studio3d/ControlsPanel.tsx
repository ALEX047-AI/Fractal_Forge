/** Right-hand inspector of the 3D Studio. */
import { RotateCcw } from 'lucide-react';
import type React from 'react';
import type { Stop } from '../../api/types';
import { paletteCss } from '../../lib/palettes';
import { IconButton, SectionTitle, Slider, Toggle } from '../ui';
import { cn } from '../../lib/cn';
import { LIMITS_3D, type Studio3DSettings } from './settings';
import type { Translate } from '../../lib/i18n';

type T = Translate;

interface Props {
  s: Studio3DSettings;
  set: (patch: Partial<Studio3DSettings>) => void;
  stops: Stop[];
  paletteName: string;
  t: T;
  onResetCamera: () => void;
  onResetAll: () => void;
  cpuMode: boolean;
}

function Row({
  label,
  value,
  children,
  title
}: {
  label: string;
  value: React.ReactNode;
  children: React.ReactNode;
  title?: string;
}) {
  return (
    <div className="space-y-0.5" title={title}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[10.5px] text-ff-mute">{label}</span>
        <span className="font-mono text-[10px] tabular-nums text-ff-dim">{value}</span>
      </div>
      {children}
    </div>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step,
  onChange,
  fmt,
  title,
  disabled
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt?: (v: number) => string;
  title?: string;
  disabled?: boolean;
}) {
  return (
    <Row label={label} value={fmt ? fmt(value) : String(value)} title={title}>
      <Slider label={label} value={value} min={min} max={max} step={step} onChange={onChange} disabled={disabled} />
    </Row>
  );
}

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-[10.5px] text-ff-mute">{label}</span>
      <span className="flex items-center gap-1.5">
        <span className="font-mono text-[10px] text-ff-dim">{value}</span>
        <input
          type="color"
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-5 w-8 cursor-pointer rounded-[2px] border border-ff-line bg-ff-bg p-0"
        />
      </span>
    </label>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
  hint
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-2" title={hint}>
      <span className="text-[10.5px] text-ff-mute">{label}</span>
      <Toggle checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

function Segmented<V extends string>({
  value,
  options,
  onChange,
  label
}: {
  value: V;
  options: { value: V; label: string }[];
  onChange: (v: V) => void;
  label: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="grid border border-ff-line"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'h-6 truncate px-1.5 text-[11px] transition-colors',
            value === o.value ? 'bg-ff-accent/20 text-ff-ink' : 'text-ff-mute hover:bg-ff-raise hover:text-ff-dim'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

const f2 = (v: number) => v.toFixed(2);
const deg = (v: number) => `${v.toFixed(0)}°`;

export default function ControlsPanel({ s, set, stops, paletteName, t, onResetCamera, onResetAll, cpuMode }: Props) {
  const L = LIMITS_3D;
  const gpuOnly = cpuMode ? t('s3d.gpuOnly') : undefined;
  return (
    <div className="divide-y divide-ff-line">
      <section className="space-y-2 px-2.5 py-2.5">
        <SectionTitle right={<IconButton icon={RotateCcw} label={t('s3d.resetAll')} onClick={onResetAll} />}>
          {t('s3d.sec.object')}
        </SectionTitle>
        <Segmented
          label={t('s3d.shape')}
          value={s.shape}
          onChange={(shape) => set({ shape })}
          options={[
            { value: 'mandelbulb', label: t('s3d.shape.mandelbulb') },
            { value: 'menger', label: t('s3d.shape.menger') }
          ]}
        />
        {s.shape === 'mandelbulb' ? (
          <>
            <Range
              label={t('s3d.power')}
              value={s.power}
              min={L.power[0]}
              max={L.power[1]}
              step={0.1}
              fmt={(v) => v.toFixed(1)}
              onChange={(power) => set({ power })}
            />
            <Range
              label={t('s3d.iterations')}
              value={s.iterations}
              min={L.iterations[0]}
              max={L.iterations[1]}
              step={1}
              onChange={(iterations) => set({ iterations })}
            />
            <Range
              label={t('s3d.bailout')}
              value={s.bailout}
              min={L.bailout[0]}
              max={L.bailout[1]}
              step={0.1}
              fmt={f2}
              title={cpuMode ? t('s3d.bailoutCpu') : undefined}
              onChange={(bailout) => set({ bailout })}
            />
          </>
        ) : (
          <Range
            label={t('s3d.level')}
            value={s.mengerLevel}
            min={L.mengerLevel[0]}
            max={L.mengerLevel[1]}
            step={1}
            onChange={(mengerLevel) => set({ mengerLevel })}
          />
        )}
        <p className="font-mono text-[10px] leading-relaxed text-ff-mute">
          {s.shape === 'mandelbulb' ? t('s3d.formula.bulb') : t('s3d.formula.menger')}
        </p>
      </section>

      <section className="space-y-2 px-2.5 py-2.5">
        <SectionTitle right={<IconButton icon={RotateCcw} label={t('s3d.resetCamera')} onClick={onResetCamera} />}>
          {t('s3d.sec.camera')}
        </SectionTitle>
        <Range
          label={t('s3d.yaw')}
          value={s.yaw}
          min={-180}
          max={180}
          step={0.5}
          fmt={(v) => `${v.toFixed(1)}°`}
          onChange={(yaw) => set({ yaw })}
        />
        <Range
          label={t('s3d.pitch')}
          value={s.pitch}
          min={-89}
          max={89}
          step={0.5}
          fmt={(v) => `${v.toFixed(1)}°`}
          onChange={(pitch) => set({ pitch })}
        />
        <Range
          label={t('s3d.distance')}
          value={s.distance}
          min={1.2}
          max={12}
          step={0.01}
          fmt={f2}
          onChange={(distance) => set({ distance })}
        />
        <Range
          label={t('s3d.fov')}
          value={s.fov}
          min={10}
          max={120}
          step={1}
          fmt={deg}
          onChange={(fov) => set({ fov })}
        />
        <p className="text-[10px] leading-relaxed text-ff-mute">{t('s3d.controlsHint')}</p>
      </section>

      <section className="space-y-2 px-2.5 py-2.5">
        <SectionTitle>{t('s3d.sec.quality')}</SectionTitle>
        <Range
          label={t('s3d.maxSteps')}
          value={s.maxSteps}
          min={L.maxSteps[0]}
          max={L.maxSteps[1]}
          step={8}
          onChange={(maxSteps) => set({ maxSteps })}
        />
        <Range
          label={t('s3d.epsilon')}
          value={Math.log10(s.epsilon)}
          min={-4}
          max={-2}
          step={0.05}
          fmt={() => s.epsilon.toExponential(1)}
          title={t('s3d.epsilonHint')}
          onChange={(v) => set({ epsilon: +Math.pow(10, v).toPrecision(3) })}
        />
        <Range
          label={t('s3d.renderScale')}
          value={s.renderScale}
          min={L.renderScale[0]}
          max={L.renderScale[1]}
          step={0.05}
          fmt={(v) => `${Math.round(v * 100)}%`}
          title={gpuOnly}
          disabled={cpuMode}
          onChange={(renderScale) => set({ renderScale })}
        />
        <ToggleRow
          label={t('s3d.adaptive')}
          hint={t('s3d.adaptiveHint')}
          checked={s.adaptive}
          onChange={(adaptive) => set({ adaptive })}
        />
      </section>

      <section className="space-y-2 px-2.5 py-2.5">
        <SectionTitle>{t('s3d.sec.light')}</SectionTitle>
        <Range
          label={t('s3d.lightAz')}
          value={s.lightAzimuth}
          min={-180}
          max={180}
          step={1}
          fmt={deg}
          onChange={(lightAzimuth) => set({ lightAzimuth })}
        />
        <Range
          label={t('s3d.lightEl')}
          value={s.lightElevation}
          min={-89}
          max={89}
          step={1}
          fmt={deg}
          onChange={(lightElevation) => set({ lightElevation })}
        />
        <Range
          label={t('s3d.ambient')}
          value={s.ambient}
          min={0}
          max={1}
          step={0.01}
          fmt={f2}
          onChange={(ambient) => set({ ambient })}
        />
        <Range
          label={t('s3d.diffuse')}
          value={s.diffuse}
          min={0}
          max={2}
          step={0.01}
          fmt={f2}
          title={gpuOnly}
          onChange={(diffuse) => set({ diffuse })}
        />
        <Range
          label={t('s3d.specular')}
          value={s.specular}
          min={0}
          max={2}
          step={0.01}
          fmt={f2}
          title={gpuOnly}
          onChange={(specular) => set({ specular })}
        />
        <ToggleRow label={t('s3d.ao')} hint={t('s3d.aoHint')} checked={s.ao} onChange={(ao) => set({ ao })} />
        {s.ao ? (
          <Range
            label={t('s3d.aoStrength')}
            value={s.aoStrength}
            min={0}
            max={1}
            step={0.05}
            fmt={f2}
            title={gpuOnly}
            onChange={(aoStrength) => set({ aoStrength })}
          />
        ) : null}
        <ToggleRow
          label={t('s3d.shadows')}
          hint={cpuMode ? t('s3d.gpuOnly') : t('s3d.shadowsHint')}
          checked={s.shadows}
          onChange={(shadows) => set({ shadows })}
        />
        {s.shadows ? (
          <Range
            label={t('s3d.shadowSoft')}
            value={s.shadowSoftness}
            min={2}
            max={64}
            step={1}
            title={t('s3d.shadowSoftHint')}
            onChange={(shadowSoftness) => set({ shadowSoftness })}
          />
        ) : null}
      </section>

      <section className="space-y-2 px-2.5 py-2.5">
        <SectionTitle>{t('s3d.sec.color')}</SectionTitle>
        <Segmented
          label={t('s3d.colorSource')}
          value={s.colorSource}
          onChange={(colorSource) => set({ colorSource })}
          options={[
            { value: 'palette', label: t('s3d.color.palette') },
            { value: 'custom', label: t('s3d.color.custom') }
          ]}
        />
        {s.colorSource === 'palette' ? (
          <div className="space-y-1">
            <div className="h-3 w-full border border-ff-line" style={{ background: paletteCss(stops) }} />
            <p className="text-[10px] leading-relaxed text-ff-mute">
              {t('s3d.color.paletteHint', { name: paletteName, n: Math.min(stops.length, 8) })}
            </p>
            {stops.length > 8 ? (
              <p className="text-[10px] text-ff-warn">{t('s3d.color.resampled', { n: stops.length })}</p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            <ColorRow label={t('s3d.colorA')} value={s.colorA} onChange={(colorA) => set({ colorA })} />
            <ColorRow label={t('s3d.colorB')} value={s.colorB} onChange={(colorB) => set({ colorB })} />
          </div>
        )}
        <Range
          label={t('s3d.colorScale')}
          value={s.colorScale}
          min={0.1}
          max={4}
          step={0.05}
          fmt={f2}
          title={gpuOnly || t('s3d.colorScaleHint')}
          onChange={(colorScale) => set({ colorScale })}
        />
        <Range
          label={t('s3d.colorOffset')}
          value={s.colorOffset}
          min={-1}
          max={1}
          step={0.01}
          fmt={f2}
          title={gpuOnly}
          onChange={(colorOffset) => set({ colorOffset })}
        />
        <ColorRow label={t('s3d.background')} value={s.background} onChange={(background) => set({ background })} />
        <Range
          label={t('s3d.glow')}
          value={s.glow}
          min={0}
          max={2}
          step={0.05}
          fmt={f2}
          title={gpuOnly}
          onChange={(glow) => set({ glow })}
        />
        <ColorRow label={t('s3d.glowColor')} value={s.glowColor} onChange={(glowColor) => set({ glowColor })} />
      </section>
    </div>
  );
}
