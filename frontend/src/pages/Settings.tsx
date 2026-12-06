import { useMemo, useState, type ReactNode } from 'react';
import { APP_VERSION } from '../lib/version';
import { errorText } from '../api/client';
import { Check, Info, RefreshCw, Trash2 } from 'lucide-react';
import FFLogo from '../components/Logo';
import GpuSettingsPanel from '../components/gpu2d/GpuSettingsPanel';
import {
  EXPORT_PRESETS,
  STATE_KEY,
  clearOwned,
  exportFits,
  ownedKeys,
  usedBytes
} from '../components/settings/storage';
import { Button, Chip, Field, IconButton, KeyValue, Note, NumberInput, Panel, Slider, Toggle } from '../components/ui';
import { cn } from '../lib/cn';
import { LANGS } from '../lib/i18n';
import { ACCENTS, useFF } from '../lib/store';

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-ff-line/50 py-1.5 last:border-0">
      <div className="min-w-0">
        <div className="text-[11.5px] text-ff-ink">{label}</div>
        {hint ? <div className="text-[10.5px] leading-snug text-ff-mute">{hint}</div> : null}
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  );
}

export default function Settings() {
  const {
    t,
    lang,
    setLang,
    theme,
    setTheme,
    accent,
    setAccent,
    settings,
    setSettings,
    health,
    catalog,
    catalogError,
    loadCatalog,
    askConfirm,
    notify
  } = useFF();
  const [tick, setTick] = useState(0);
  const storage = useMemo(() => {
    try {
      return { keys: ownedKeys(localStorage), bytes: usedBytes(localStorage) };
    } catch {
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, settings, lang, theme, accent]);
  const limits = catalog?.limits ?? null;
  const fits = exportFits(settings.exportWidth, settings.exportHeight, limits);

  const clearLocal = () =>
    askConfirm({
      title: t('set.clearTitle'),
      message: t('set.clearMessage'),
      confirmLabel: t('set.clearConfirm'),
      danger: true,
      onConfirm: () => {
        try {
          clearOwned(localStorage);
          window.location.reload();
        } catch (e) {
          notify(errorText(e), 'err');
          setTick((v) => v + 1);
        }
      }
    });

  return (
    <div className="ff-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-[1080px] p-3">
        <div className="mb-2 flex items-end justify-between gap-2">
          <div>
            <h1 className="text-[16px] font-semibold tracking-tight text-ff-ink">{t('nav.settings')}</h1>
            <p className="text-[11px] text-ff-mute">{t('set.subtitle')}</p>
          </div>
          <Chip tone="accent">{`v${APP_VERSION}`}</Chip>
        </div>

        <div className="grid gap-2 lg:grid-cols-2">
          <Panel title={t('set.interface')}>
            <Row label={t('common.language')}>
              <div
                className="inline-flex overflow-hidden rounded-[3px] border border-ff-line"
                role="radiogroup"
                aria-label={t('common.language')}
              >
                {LANGS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    role="radio"
                    aria-checked={lang === l.id}
                    onClick={() => setLang(l.id)}
                    className={cn(
                      'h-6 px-2.5 text-[11px]',
                      lang === l.id ? 'bg-ff-accent/20 text-ff-ink' : 'bg-ff-bg text-ff-dim hover:bg-ff-raise'
                    )}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </Row>
            <Row label={t('common.theme')}>
              <div
                className="inline-flex overflow-hidden rounded-[3px] border border-ff-line"
                role="radiogroup"
                aria-label={t('common.theme')}
              >
                {(['dark', 'light'] as const).map((th) => (
                  <button
                    key={th}
                    type="button"
                    role="radio"
                    aria-checked={theme === th}
                    onClick={() => setTheme(th)}
                    className={cn(
                      'h-6 px-2.5 text-[11px]',
                      theme === th ? 'bg-ff-accent/20 text-ff-ink' : 'bg-ff-bg text-ff-dim hover:bg-ff-raise'
                    )}
                  >
                    {t(th === 'dark' ? 'common.dark' : 'common.light')}
                  </button>
                ))}
              </div>
            </Row>
            <Row label={t('common.accent')}>
              <div className="flex items-center gap-1.5">
                {ACCENTS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setAccent(c)}
                    aria-label={c}
                    aria-pressed={accent.toLowerCase() === c.toLowerCase()}
                    title={c}
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-[3px] border-2',
                      accent.toLowerCase() === c.toLowerCase() ? 'border-ff-ink' : 'border-transparent'
                    )}
                    style={{ background: c }}
                  >
                    {accent.toLowerCase() === c.toLowerCase() ? <Check size={11} className="text-white" /> : null}
                  </button>
                ))}
                <input
                  type="color"
                  value={accent}
                  aria-label={t('set.customAccent')}
                  title={t('set.customAccent')}
                  onChange={(e) => setAccent(e.target.value)}
                  className="ml-1 h-5 w-7 cursor-pointer rounded-[2px] border border-ff-line bg-ff-bg"
                />
              </div>
            </Row>
            <Row label={t('set.reducedMotion')} hint={t('set.reducedMotionHint')}>
              <Toggle
                checked={settings.reducedMotion}
                onChange={(v) => setSettings({ reducedMotion: v })}
                label={t('set.reducedMotion')}
              />
            </Row>
            <Row label={t('set.showAxes')} hint={t('set.showAxesHint')}>
              <Toggle
                checked={settings.showAxes}
                onChange={(v) => setSettings({ showAxes: v })}
                label={t('set.showAxes')}
              />
            </Row>
          </Panel>

          <Panel title={t('set.rendering')}>
            <Field label={t('set.previewScale')} hint={`${Math.round(settings.previewScale * 100)} %`}>
              <Slider
                label={t('set.previewScale')}
                value={settings.previewScale}
                min={0.125}
                max={0.5}
                step={0.025}
                onChange={(v) => setSettings({ previewScale: Math.round(v * 1000) / 1000 })}
              />
            </Field>
            <p className="mb-2 mt-1 text-[10.5px] leading-snug text-ff-mute">{t('set.previewScaleHint')}</p>
            <Field label={t('set.supersample')} hint={`${settings.supersample}×${settings.supersample}`}>
              <div
                className="inline-flex overflow-hidden rounded-[3px] border border-ff-line"
                role="radiogroup"
                aria-label={t('set.supersample')}
              >
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={settings.supersample === n}
                    onClick={() => setSettings({ supersample: n })}
                    className={cn(
                      'h-6 px-3 font-mono text-[11px]',
                      settings.supersample === n
                        ? 'bg-ff-accent/20 text-ff-ink'
                        : 'bg-ff-bg text-ff-dim hover:bg-ff-raise'
                    )}
                  >
                    {n}×
                  </button>
                ))}
              </div>
            </Field>
            <p className="mb-2 mt-1 text-[10.5px] leading-snug text-ff-mute">{t('set.supersampleHint')}</p>
            <Field label={t('set.exportSize')} hint="px">
              <div className="flex items-center gap-1">
                <NumberInput
                  value={settings.exportWidth}
                  integer
                  min={16}
                  max={limits?.max_side ?? 8192}
                  step={16}
                  onChange={(v) => setSettings({ exportWidth: v })}
                  ariaLabel={t('common.width')}
                />
                <span className="text-ff-mute">×</span>
                <NumberInput
                  value={settings.exportHeight}
                  integer
                  min={16}
                  max={limits?.max_side ?? 8192}
                  step={16}
                  onChange={(v) => setSettings({ exportHeight: v })}
                  ariaLabel={t('common.height')}
                />
              </div>
            </Field>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {EXPORT_PRESETS.map((p) => {
                const ok = exportFits(p.w, p.h, limits);
                return (
                  <Button
                    key={p.label}
                    size="xs"
                    variant={settings.exportWidth === p.w && settings.exportHeight === p.h ? 'cyan' : 'subtle'}
                    disabled={!ok}
                    title={ok ? `${p.w}×${p.h}` : t('set.exportTooBig')}
                    onClick={() => setSettings({ exportWidth: p.w, exportHeight: p.h })}
                  >
                    {p.label}
                  </Button>
                );
              })}
            </div>
            <div className="mt-1.5 text-[10.5px] text-ff-mute">
              {((settings.exportWidth * settings.exportHeight) / 1e6).toFixed(1)} MP
              {limits
                ? ` · ${t('set.exportLimit', { mp: (limits.max_export_pixels / 1e6).toFixed(0), side: limits.max_side })}`
                : ''}
            </div>
            {!fits ? (
              <div className="mt-1.5">
                <Note tone="warn">{t('set.exportTooBig')}</Note>
              </div>
            ) : null}
          </Panel>

          <GpuSettingsPanel />

          <Panel title={t('set.storage')}>
            <Row label={t('set.autosave')} hint={t('set.autosaveHint')}>
              <Toggle
                checked={settings.autosave}
                onChange={(v) => setSettings({ autosave: v })}
                label={t('set.autosave')}
              />
            </Row>
            <KeyValue
              label={t('set.localUsed')}
              value={storage ? `${(storage.bytes / 1024).toFixed(1)} KB` : t('set.storageUnavailable')}
            />
            <KeyValue label={t('set.localKeys')} value={storage ? storage.keys.join(', ') || '—' : '—'} />
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <Button variant="danger" icon={Trash2} onClick={clearLocal} disabled={!storage}>
                {t('set.clear')}
              </Button>
              <IconButton icon={RefreshCw} label={t('set.refresh')} onClick={() => setTick((v) => v + 1)} />
            </div>
            <p className="mt-1.5 text-[10.5px] leading-relaxed text-ff-mute">
              {t('set.clearHint', { key: STATE_KEY })}
            </p>
          </Panel>

          <Panel
            title={t('set.engine')}
            actions={
              <IconButton
                icon={RefreshCw}
                label={t('app.retry')}
                onClick={() => void loadCatalog()}
                className="h-6 w-6"
                size={12}
              />
            }
          >
            {catalogError ? (
              <Note tone="err">
                {t('app.backendDown')} {catalogError}
              </Note>
            ) : null}
            <KeyValue label={t('set.appVersion')} value={APP_VERSION} />
            <KeyValue label={t('set.serverVersion')} value={health?.version ?? '—'} />
            <KeyValue label={t('set.engineId')} value={health?.engine ?? catalog?.engine ?? '—'} />
            <KeyValue
              label="JIT"
              value={
                health ? (
                  <span className="inline-flex items-center gap-1">
                    <Chip tone={health.jit_available ? 'ok' : 'warn'}>
                      {health.jit_available ? t('set.jitOn') : t('set.jitOff')}
                    </Chip>
                    <span className="font-mono text-[10.5px] text-ff-mute">{health.jit}</span>
                  </span>
                ) : (
                  '—'
                )
              }
            />
            <KeyValue
              label="FFmpeg"
              value={
                health ? (
                  <Chip tone={health.ffmpeg ? 'ok' : 'warn'}>
                    {health.ffmpeg ? t('set.ffmpegOn') : t('set.ffmpegOff')}
                  </Chip>
                ) : (
                  '—'
                )
              }
            />
            {catalog ? (
              <>
                <KeyValue label={t('set.animFormats')} value={catalog.animation.formats.join(', ')} />
                <KeyValue
                  label={t('set.limRender')}
                  value={`${(catalog.limits.max_render_pixels / 1e6).toFixed(1)} MP`}
                />
                <KeyValue
                  label={t('set.limExport')}
                  value={`${(catalog.limits.max_export_pixels / 1e6).toFixed(1)} MP`}
                />
                <KeyValue label={t('set.limSide')} value={`${catalog.limits.max_side} px`} />
                <KeyValue label={t('set.limIter')} value={catalog.limits.max_iter.toLocaleString()} />
                <KeyValue label={t('set.lim3d')} value={`${(catalog.limits.max_3d_pixels / 1e6).toFixed(2)} MP`} />
                <KeyValue label={t('set.limFrames')} value={catalog.limits.max_animation_frames} />
              </>
            ) : null}
          </Panel>

          <Panel title={t('set.about')} className="lg:col-span-2">
            <div className="flex items-start gap-3">
              <FFLogo size={40} />
              <div className="min-w-0 space-y-1.5">
                <div>
                  <div className="text-[13px] font-semibold text-ff-ink">FractalForge {APP_VERSION}</div>
                  <div className="text-[10.5px] text-ff-mute">{t('app.subtitle')} · Sukharev Engineering Lab</div>
                </div>
                <p className="text-[11px] leading-relaxed text-ff-dim">{t('set.aboutText')}</p>
                <KeyValue label={t('set.participants')} value="Sukharev Engineering Lab" mono={false} />
                <p className="flex items-start gap-1.5 text-[10.5px] leading-relaxed text-ff-mute">
                  <Info size={11} className="mt-[2px] shrink-0 text-ff-cyan" /> {t('set.attribution')}
                </p>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
