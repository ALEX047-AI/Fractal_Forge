import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Clock, Cpu, FolderOpen, Play, Plus, RefreshCw } from 'lucide-react';
import { api, errorText } from '../api/client';
import type { FractalId, ProjectSummary } from '../api/types';
import FractalCanvas from '../components/FractalCanvas';
import Thumb from '../components/Thumb';
import { PRESETS } from '../components/gallery/presets';
import { resolveColor, resolveParams } from '../components/gallery/logic';
import { WORKFLOWS } from '../components/overview/workflows';
import { Button, Chip, IconButton, KeyValue, Note, Panel } from '../components/ui';
import { useFF } from '../lib/store';
import { formatComplex, formatZoom } from '../lib/view';

const FEATURED = [
  'seahorse-valley',
  'douady-rabbit',
  'burning-ship-detail',
  'newton-5',
  'barnsley-fern',
  'siegel-disk'
];

export default function Overview() {
  const navigate = useNavigate();
  const {
    t,
    label,
    lang,
    params,
    color,
    spec,
    project,
    openProject,
    setProjectDialog,
    askConfirm,
    health,
    catalog,
    catalogError,
    loadCatalog,
    customPalettes,
    bookmarks,
    savedFractals,
    loadState
  } = useFF();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [projError, setProjError] = useState<string | null>(null);

  const loadProjects = useCallback(async () => {
    setProjError(null);
    try {
      const list = await api.projects();
      setProjects([...list].sort((a, b) => (b.modified || 0) - (a.modified || 0)));
    } catch (e) {
      setProjError(errorText(e));
      setProjects([]);
    }
  }, []);
  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const fam = spec(params.fractal);
  const famName = (fid: FractalId | null) => (fid ? label(spec(fid)?.name) || fid : '—');
  const date = (ts: number | null | undefined) =>
    ts
      ? new Date(ts * 1000).toLocaleString(lang === 'en' ? 'en-GB' : 'ru-RU', {
          dateStyle: 'short',
          timeStyle: 'short'
        })
      : '—';

  const openRecent = (p: ProjectSummary) => {
    const go = async () => {
      await openProject(p.id);
      void navigate('/studio');
    };
    if (project.dirty) {
      askConfirm({
        title: t('projects.discardTitle'),
        message: t('projects.discard'),
        confirmLabel: t('common.open'),
        danger: true,
        onConfirm: () => void go()
      });
    } else void go();
  };

  const openPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    const full = resolveParams(p.params, spec(p.params.fractal), params);
    loadState(
      { ...full, formula: params.formula, formula_mode: params.formula_mode, formula_params: params.formula_params },
      resolveColor(p.color)
    );
    void navigate('/studio');
  };

  return (
    <div className="ff-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-[1500px] space-y-3 p-3">
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
          <section className="relative h-[300px] overflow-hidden border border-ff-line bg-black md:h-[360px]">
            <FractalCanvas
              params={params}
              color={color}
              interactive={false}
              maxPixels={1_200_000}
              previewScale={0.25}
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-ff-bg via-ff-bg/75 to-transparent px-3 pb-3 pt-14">
              <h1 className="font-display text-[20px] font-semibold tracking-tight text-ff-ink">{t('ov.heroTitle')}</h1>
              <p className="mt-0.5 max-w-[78ch] text-[11.5px] leading-relaxed text-ff-dim">{t('ov.heroText')}</p>
              <p className="mt-1.5 font-mono text-[10.5px] text-ff-mute">
                {label(fam?.name) || params.fractal} · {formatComplex(params.center_x, params.center_y, 6)} ·{' '}
                {formatZoom(params.span, fam?.view.span)} · {label(fam?.formula)}
              </p>
            </div>
          </section>

          <aside className="flex flex-col gap-2">
            <Panel title={t('ov.continue')} dense>
              <div className="px-2.5 pt-2">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-medium text-ff-ink" title={project.name}>
                    {project.name}
                  </span>
                  {project.dirty ? (
                    <Chip tone="warn">{t('top.unsaved')}</Chip>
                  ) : project.id ? (
                    <Chip tone="ok">{t('top.saved')}</Chip>
                  ) : null}
                </div>
                <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-ff-mute">
                  <Clock size={10} /> {project.modified ? date(project.modified) : t('ov.notSaved')}
                </div>
                <div className="mt-1.5">
                  <KeyValue label={t('common.family')} value={label(fam?.name) || params.fractal} mono={false} />
                  <KeyValue label={t('ov.bookmarks')} value={bookmarks.length} />
                  <KeyValue label={t('ov.library')} value={savedFractals.length} />
                </div>
              </div>
              <div className="space-y-1.5 p-2.5">
                <Button variant="primary" size="md" className="w-full" icon={Play} onClick={() => navigate('/studio')}>
                  {t('ov.openStudio')}
                </Button>
                <div className="grid grid-cols-2 gap-1.5">
                  <Button icon={Plus} onClick={() => setProjectDialog({ mode: 'new' })}>
                    {t('top.new')}
                  </Button>
                  <Button icon={FolderOpen} onClick={() => setProjectDialog({ mode: 'open' })}>
                    {t('common.open')}
                  </Button>
                </div>
              </div>
            </Panel>

            <Panel
              title={t('ov.engine')}
              dense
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
              <div className="px-2.5 py-1.5">
                {catalogError ? (
                  <Note tone="err">
                    {t('app.backendDown')} {catalogError}
                  </Note>
                ) : null}
                <KeyValue label={t('ov.version')} value={health?.version || catalog?.version || '—'} />
                <KeyValue label={t('ov.engineId')} value={catalog?.engine || health?.engine || '—'} />
                <KeyValue
                  label={t('ov.jit')}
                  value={
                    health ? (
                      <Chip tone={health.jit_available ? 'ok' : 'warn'} title={health.jit}>
                        {health.jit_available ? t('ov.jitOn') : t('ov.jitOff')}
                      </Chip>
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
                        {health.ffmpeg ? t('ov.ffmpegOn') : t('ov.ffmpegOff')}
                      </Chip>
                    ) : (
                      '—'
                    )
                  }
                />
                <KeyValue label={t('ov.families')} value={catalog ? catalog.fractals.length : '—'} />
                <KeyValue
                  label={t('ov.palettes')}
                  value={
                    catalog
                      ? `${catalog.palettes.length}${customPalettes.length ? ` + ${customPalettes.length}` : ''}`
                      : '—'
                  }
                />
                <KeyValue label={t('ov.shapes3d')} value={catalog ? catalog.three_d.length : '—'} />
                {health && !health.jit_available ? (
                  <p className="mt-1 text-[10px] leading-relaxed text-ff-mute">{t('ov.jitHint')}</p>
                ) : null}
                <p className="mt-1 flex items-center gap-1 text-[10px] text-ff-mute">
                  <Cpu size={10} /> {t('ov.cpuNote')}
                </p>
              </div>
            </Panel>
          </aside>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title={t('ov.workflows')} dense>
            <ul>
              {WORKFLOWS.map((w) => (
                <li key={w.path}>
                  <button
                    type="button"
                    onClick={() => navigate(w.path)}
                    className="group flex w-full items-center gap-2.5 border-b border-ff-line/50 px-2.5 py-1.5 text-left last:border-0 hover:bg-ff-raise"
                  >
                    <w.icon size={14} className="shrink-0 text-ff-accent" />
                    <span className="w-[150px] shrink-0 truncate text-[11.5px] font-medium text-ff-ink">
                      {t(w.key)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11px] text-ff-mute">{t(w.desc)}</span>
                    <ArrowRight
                      size={11}
                      className="shrink-0 text-ff-mute transition-transform group-hover:translate-x-0.5"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </Panel>

          <Panel
            title={t('ov.recent')}
            dense
            actions={
              <>
                <IconButton
                  icon={RefreshCw}
                  label={t('app.retry')}
                  onClick={() => void loadProjects()}
                  className="h-6 w-6"
                  size={12}
                />
                <Button size="xs" variant="ghost" onClick={() => setProjectDialog({ mode: 'open' })}>
                  {t('ov.allProjects')}
                </Button>
              </>
            }
          >
            {projError ? (
              <div className="p-2.5">
                <Note tone="err">{projError}</Note>
              </div>
            ) : null}
            {projects === null ? (
              <p className="ff-pulse px-2.5 py-3 text-[11px] text-ff-mute">{t('common.loading')}</p>
            ) : projects.length === 0 && !projError ? (
              <p className="px-2.5 py-3 text-[11px] text-ff-mute">
                {t('projects.none')}. {t('projects.noneHint')}
              </p>
            ) : (
              <ul>
                {projects.slice(0, 7).map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      disabled={!p.ok}
                      onClick={() => openRecent(p)}
                      title={p.ok ? t('common.open') : p.error}
                      className="flex w-full items-center gap-3 border-b border-ff-line/50 px-2.5 py-1.5 text-left last:border-0 hover:bg-ff-raise disabled:opacity-50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 truncate text-[11.5px] text-ff-ink">
                          {p.name}
                          {p.id === project.id ? <Chip tone="accent">{t('ov.current')}</Chip> : null}
                          {!p.ok ? <Chip tone="err">{t('common.error')}</Chip> : null}
                        </span>
                        <span className="font-mono text-[10px] text-ff-mute">
                          {famName(p.fractal)} · {date(p.modified)}
                        </span>
                      </span>
                      <ArrowRight size={11} className="shrink-0 text-ff-mute" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <section>
          <div className="mb-1.5 flex items-baseline justify-between">
            <h2 className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ff-mute">{t('ov.featured')}</h2>
            <button
              type="button"
              onClick={() => navigate('/gallery')}
              className="text-[10.5px] text-ff-mute hover:text-ff-accent"
            >
              {t('nav.gallery')} · {t('ov.presetCount', { n: PRESETS.length })} →
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
            {FEATURED.map((id) => {
              const p = PRESETS.find((x) => x.id === id);
              if (!p) return null;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => openPreset(id)}
                  title={t('common.openInStudio')}
                  className="overflow-hidden border border-ff-line bg-ff-panel text-left transition-colors hover:border-ff-accent/50"
                >
                  <Thumb params={p.params} color={p.color} width={240} height={140} alt={label(p.name)} />
                  <span className="block truncate px-1.5 py-1 text-[10.5px] text-ff-ink">{label(p.name)}</span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
