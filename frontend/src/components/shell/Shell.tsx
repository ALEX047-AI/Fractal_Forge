import React, { useEffect, useState } from 'react';
import { APP_VERSION } from '../../lib/version';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Download,
  FilePlus2,
  FileJson,
  FolderOpen,
  Info,
  PanelLeftClose,
  PanelLeftOpen,
  PencilLine,
  Redo2,
  Save,
  SaveAll,
  Settings as SettingsIcon,
  Undo2,
  Upload,
  XCircle
} from 'lucide-react';
import FFLogo from '../Logo';
import { Button, Chip, IconButton, Menu, Modal, Select } from '../ui';
import { cn } from '../../lib/cn';
import { WORKSPACES } from '../../lib/navigation';
import { useFF } from '../../lib/store';
import { LANGS, type Lang } from '../../lib/i18n';
import { formatComplex, formatZoom } from '../../lib/view';
import ExportDialog from '../ExportDialog';
import ProjectDialogs from '../ProjectDialogs';

const RENDER_TONE = { idle: 'neutral', rendering: 'cyan', done: 'ok', cancelled: 'warn', error: 'err' } as const;

function TopBar() {
  const navigate = useNavigate();
  const location = useLocation();
  const ff = useFF();
  const {
    t,
    lang,
    setLang,
    project,
    canUndo,
    canRedo,
    undo,
    redo,
    status,
    openExport,
    setProjectDialog,
    saveProject,
    downloadProjectFile
  } = ff;
  const workspace = WORKSPACES.find((w) => w.path === location.pathname) || WORKSPACES[0];

  return (
    <header className="flex h-11 shrink-0 items-center gap-1.5 border-b border-ff-line bg-ff-panel px-2">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="flex items-center gap-2 rounded-[3px] px-1 py-1 transition-colors hover:bg-ff-raise"
        title="FractalForge"
      >
        <FFLogo size={22} />
        <span className="flex flex-col leading-none">
          <span className="font-display text-[12.5px] font-semibold tracking-tight text-ff-ink">FractalForge</span>
          <span className="mt-[2px] text-[8.5px] uppercase tracking-[0.14em] text-ff-mute">{t('app.subtitle')}</span>
        </span>
      </button>
      <div className="mx-1 h-5 w-px bg-ff-line" />
      <Menu
        label={t('top.file')}
        items={[
          { label: t('top.new'), icon: FilePlus2, onClick: () => setProjectDialog({ mode: 'new' }) },
          { label: t('top.open'), icon: FolderOpen, onClick: () => setProjectDialog({ mode: 'open' }) },
          { label: t('top.save'), icon: Save, hint: 'Ctrl+S', onClick: () => void saveProject(false) },
          { label: t('top.saveAs'), icon: SaveAll, onClick: () => void saveProject(true) },
          { label: t('top.rename'), icon: PencilLine, onClick: () => setProjectDialog({ mode: 'rename' }) },
          { separator: true },
          { label: t('top.import'), icon: Upload, onClick: () => setProjectDialog({ mode: 'import' }) },
          { label: t('top.exportProject'), icon: FileJson, onClick: () => void downloadProjectFile() },
          { label: t('top.export'), icon: Download, hint: 'Ctrl+E', onClick: openExport }
        ]}
      />
      <div className="flex items-center gap-0.5">
        <IconButton icon={Undo2} label={t('top.undo')} onClick={undo} disabled={!canUndo} />
        <IconButton icon={Redo2} label={t('top.redo')} onClick={redo} disabled={!canRedo} />
      </div>
      <div className="mx-1 h-5 w-px bg-ff-line" />
      <button
        type="button"
        onClick={() => setProjectDialog({ mode: 'rename' })}
        className="max-w-[260px] truncate rounded-[3px] px-1 text-left text-[11.5px] text-ff-ink transition-colors hover:bg-ff-raise"
        title={t('top.rename')}
      >
        {project.name}
      </button>
      <span className={cn('text-[10px]', project.dirty ? 'text-ff-warn' : 'text-ff-mute')}>
        {project.dirty ? `● ${t('top.unsaved')}` : project.id ? t('top.saved') : ''}
      </span>
      <div className="ml-auto flex items-center gap-1.5">
        <div className="hidden items-center gap-1.5 xl:flex">
          <Chip tone={RENDER_TONE[status.render]}>
            <Circle size={5} className="fill-current" />
            {t(`status.${status.render}`)}
          </Chip>
          <span className="font-mono text-[10px] text-ff-mute">
            {status.width && status.height ? `${status.width}×${status.height}` : '—'}
          </span>
        </div>
        <div className="hidden w-[176px] md:block">
          <Select
            ariaLabel={t('nav.workspaces')}
            value={workspace.path}
            onChange={(path) => navigate(path)}
            options={WORKSPACES.map((w) => ({ value: w.path, label: t(w.key) }))}
          />
        </div>
        <Button variant="subtle" icon={Download} onClick={openExport} title={t('top.quickExport')}>
          <span className="hidden lg:inline">{t('common.export')}</span>
        </Button>
        <div className="w-[62px]">
          <Select<Lang>
            ariaLabel={t('common.language')}
            value={lang}
            onChange={setLang}
            options={LANGS.map((l) => ({ value: l.id, label: l.short }))}
          />
        </div>
        <IconButton icon={SettingsIcon} label={t('top.settings')} onClick={() => navigate('/settings')} />
      </div>
    </header>
  );
}

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { t, health } = useFF();
  return (
    <aside
      className={cn(
        'flex shrink-0 flex-col border-r border-ff-line bg-ff-panel transition-[width] duration-150',
        collapsed ? 'w-[46px]' : 'w-[196px]'
      )}
    >
      <div className="flex h-7 items-center justify-between px-2">
        {collapsed ? null : (
          <span className="text-[9.5px] uppercase tracking-[0.12em] text-ff-mute">{t('nav.workspaces')}</span>
        )}
        <button
          type="button"
          onClick={onToggle}
          title={collapsed ? t('nav.expand') : t('nav.collapse')}
          aria-label={collapsed ? t('nav.expand') : t('nav.collapse')}
          className="ml-auto inline-flex h-5 w-5 items-center justify-center rounded-[3px] text-ff-mute transition-colors hover:bg-ff-raise hover:text-ff-ink"
        >
          {collapsed ? <PanelLeftOpen size={13} /> : <PanelLeftClose size={13} />}
        </button>
      </div>
      <nav className="ff-scroll flex-1 overflow-y-auto px-1 pb-2">
        {WORKSPACES.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.end}
            title={collapsed ? t(item.key) : undefined}
            className={({ isActive }) =>
              cn(
                'group relative mb-0.5 flex items-center gap-2 rounded-[3px] py-[5px] text-[11.5px] transition-colors',
                collapsed ? 'justify-center px-1' : 'px-2',
                isActive ? 'bg-ff-accent/12 text-ff-ink' : 'text-ff-dim hover:bg-ff-raise hover:text-ff-ink'
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <span className="absolute left-0 top-1 h-[calc(100%-8px)] w-[2px] rounded-r bg-ff-accent" />
                ) : null}
                <item.icon size={14} strokeWidth={1.7} className={isActive ? 'text-ff-accent' : ''} />
                {collapsed ? null : <span className="truncate">{t(item.key)}</span>}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {collapsed ? null : (
        <div className="border-t border-ff-line px-2.5 py-2 text-[9.5px] leading-relaxed text-ff-mute">
          <div className="font-mono text-ff-dim">FractalForge {health?.version || ''}</div>
          <div>{t('app.lab')}</div>
        </div>
      )}
    </aside>
  );
}

function StatusBar() {
  const { t, params, status, health } = useFF();
  const c = status.coords;
  return (
    <footer className="flex h-6 shrink-0 items-center gap-4 overflow-hidden border-t border-ff-line bg-ff-panel px-2 font-mono text-[10px] text-ff-mute">
      <span className="flex items-center gap-1.5">
        <span className="text-ff-mute/70">{t('status.coords')}</span>
        <span className="tabular-nums text-ff-dim">{c ? formatComplex(c.x, c.y, 10) : '—'}</span>
      </span>
      <span className="flex items-center gap-1.5">
        <span className="text-ff-mute/70">{t('status.zoom')}</span>
        <span className="tabular-nums text-ff-dim">{formatZoom(params.span)}</span>
      </span>
      <span className="hidden items-center gap-1.5 md:flex">
        <span className="text-ff-mute/70">{t('status.resolution')}</span>
        <span className="tabular-nums text-ff-dim">
          {status.width && status.height ? `${status.width}×${status.height}` : '—'}
        </span>
      </span>
      <span className="flex items-center gap-1.5">
        <span className="text-ff-mute/70">{t('status.iterations')}</span>
        <span className="tabular-nums text-ff-dim">{params.max_iter}</span>
      </span>
      <span className="flex items-center gap-1.5">
        <span className="text-ff-mute/70">{t('status.time')}</span>
        <span className="tabular-nums text-ff-dim">{status.time ? `${Math.round(status.time)} ms` : '—'}</span>
      </span>
      {!status.precisionOk ? <span className="text-ff-warn">{t('status.precision')}</span> : null}
      <span className="ml-auto hidden items-center gap-1.5 lg:flex">
        <span className="text-ff-mute/70">{t('status.engine')}</span>
        <span className="text-ff-dim">
          {health ? (health.jit_available ? `Numba JIT · ${health.engine}` : `NumPy · ${health.engine}`) : '—'}
        </span>
      </span>
      <span className="text-ff-mute/70">{`v${APP_VERSION}`}</span>
    </footer>
  );
}

const NOTE_TONE = {
  info: 'border-ff-line bg-ff-panel text-ff-dim',
  ok: 'border-ff-ok/40 bg-ff-panel text-ff-ok',
  warn: 'border-ff-warn/40 bg-ff-panel text-ff-warn',
  err: 'border-ff-err/40 bg-ff-panel text-ff-err'
};
const NOTE_ICON = { info: Info, ok: CheckCircle2, warn: AlertTriangle, err: XCircle };

function Notifications() {
  const { notifications } = useFF();
  return (
    <div
      className="pointer-events-none fixed bottom-9 right-3 z-[90] flex w-[320px] flex-col gap-1.5"
      aria-live="polite"
    >
      {notifications.map((n) => {
        const Icon = NOTE_ICON[n.tone];
        return (
          <div
            key={n.id}
            className={cn(
              'ff-slide pointer-events-auto flex items-start gap-2 border px-2.5 py-2 text-[11.5px] shadow-lg',
              NOTE_TONE[n.tone]
            )}
          >
            <Icon size={13} className="mt-[2px] shrink-0" />
            <span className="leading-snug">{n.text}</span>
          </div>
        );
      })}
    </div>
  );
}

function ConfirmDialog() {
  const { confirmState, closeConfirm, t } = useFF();
  return (
    <Modal
      open={Boolean(confirmState)}
      onClose={closeConfirm}
      title={confirmState?.title || t('common.confirm')}
      width="max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={closeConfirm}>
            {t('common.cancel')}
          </Button>
          <Button
            variant={confirmState?.danger === false ? 'primary' : 'danger'}
            onClick={() => {
              const fn = confirmState?.onConfirm;
              closeConfirm();
              fn?.();
            }}
          >
            {confirmState?.confirmLabel || t('common.confirm')}
          </Button>
        </>
      }
    >
      <p className="text-[12px] leading-relaxed text-ff-dim">{confirmState?.message || t('common.deleteConfirm')}</p>
    </Modal>
  );
}

function BackendGate({ children }: { children: React.ReactNode }) {
  const { catalog, catalogError, loadCatalog, t } = useFF();
  if (catalog) return <>{children}</>;
  return (
    <div data-testid="backend-gate" className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
      {catalogError ? (
        <>
          <XCircle className="text-ff-err" size={22} />
          <p className="max-w-md text-[12.5px] text-ff-ink">{t('app.backendDown')}</p>
          <p className="max-w-md font-mono text-[11px] text-ff-mute">{catalogError}</p>
          <Button variant="primary" onClick={() => void loadCatalog()}>
            {t('app.retry')}
          </Button>
        </>
      ) : (
        <p className="ff-pulse text-[12px] text-ff-mute">{t('app.loading')}</p>
      )}
    </div>
  );
}

export default function Shell() {
  const ff = useFF();
  const { theme, accentRgb, settings, setStatus, undo, redo, saveProject, openExport, lang } = ff;
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setStatus({ coords: null });
  }, [location.pathname, setStatus]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable;
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 's') {
        e.preventDefault();
        void saveProject(false);
      } else if (k === 'e') {
        e.preventDefault();
        openExport();
      } else if (!typing && k === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (!typing && (k === 'y' || (k === 'z' && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo, saveProject, openExport]);

  return (
    <div
      className={cn(
        'ff-root flex h-screen w-full flex-col overflow-hidden font-sans',
        theme === 'light' && 'ff-light',
        settings.reducedMotion && 'ff-reduce'
      )}
      style={{ ['--ff-accent' as string]: accentRgb }}
    >
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} />
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-ff-work">
          <BackendGate>
            <Outlet />
          </BackendGate>
        </main>
      </div>
      <StatusBar />
      <ExportDialog />
      <ProjectDialogs />
      <ConfirmDialog />
      <Notifications />
    </div>
  );
}
