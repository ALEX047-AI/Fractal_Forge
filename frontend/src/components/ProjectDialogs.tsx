/** New / open / rename / import project dialogs. */
import { useEffect, useState } from 'react';
import { AlertTriangle, Download, FolderOpen, Trash2, Upload } from 'lucide-react';
import { api, downloadUrl, errorText } from '../api/client';
import type { ProjectSummary } from '../api/types';
import { useFF } from '../lib/store';
import { Button, EmptyState, Field, IconButton, Modal, Note, TextInput } from './ui';

export default function ProjectDialogs() {
  const {
    projectDialog,
    setProjectDialog,
    t,
    project,
    newProject,
    renameProject,
    openProject,
    importProjectFile,
    askConfirm,
    notify
  } = useFF();
  const mode = projectDialog?.mode;
  const [name, setName] = useState('');
  const [list, setList] = useState<ProjectSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const close = () => setProjectDialog(null);

  useEffect(() => {
    setError(null);
    setFile(null);
    if (mode === 'rename') setName(project.name);
    if (mode === 'new') setName('');
    if (mode !== 'open') return undefined;
    let alive = true;
    setList(null);
    api
      .projects()
      .then((items) => {
        if (alive) setList(items);
      })
      .catch((e: unknown) => {
        if (alive) setError(errorText(e));
      });
    return () => {
      alive = false;
    };
    // Reset only when the dialog switches mode; the current project name is read once on opening.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  if (!mode) return null;

  if (mode === 'new' || mode === 'rename') {
    const submit = () => {
      if (!name.trim()) return;
      if (mode === 'new') {
        const go = () => newProject(name.trim());
        if (project.dirty)
          askConfirm({ title: t('projects.discardTitle'), message: t('projects.discard'), onConfirm: go });
        else go();
      } else {
        renameProject(name.trim());
        close();
      }
    };
    return (
      <Modal
        open
        onClose={close}
        title={mode === 'new' ? t('top.new') : t('top.rename')}
        width="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button variant="primary" disabled={!name.trim()} onClick={submit}>
              {t('common.apply')}
            </Button>
          </>
        }
      >
        <Field label={t('common.name')}>
          <TextInput
            autoFocus
            value={name}
            maxLength={120}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </Field>
      </Modal>
    );
  }

  if (mode === 'import') {
    return (
      <Modal
        open
        onClose={close}
        title={t('top.import')}
        width="max-w-md"
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="primary"
              icon={Upload}
              disabled={!file}
              onClick={async () => {
                if (!file) return;
                const go = async () => {
                  const ok = await importProjectFile(file);
                  if (!ok) setError(t('projects.importFailed'));
                };
                if (project.dirty)
                  askConfirm({
                    title: t('projects.discardTitle'),
                    message: t('projects.discard'),
                    onConfirm: () => void go()
                  });
                else await go();
              }}
            >
              {t('common.import')}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <input
            type="file"
            accept=".json,application/json"
            aria-label={t('top.import')}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="block w-full text-[11.5px] text-ff-dim file:mr-3 file:rounded-[3px] file:border file:border-ff-line file:bg-ff-raise file:px-2 file:py-1 file:text-ff-ink"
          />
          <Note>{t('projects.importNote')}</Note>
          {error ? <Note tone="err">{error}</Note> : null}
        </div>
      </Modal>
    );
  }

  // open
  return (
    <Modal
      open
      onClose={close}
      title={t('top.open')}
      subtitle={t('projects.serverStore')}
      width="max-w-2xl"
      footer={
        <Button variant="ghost" onClick={close}>
          {t('common.close')}
        </Button>
      }
    >
      {error ? <Note tone="err">{error}</Note> : null}
      {list === null && !error ? <p className="ff-pulse text-[11.5px] text-ff-mute">{t('common.loading')}</p> : null}
      {list?.length === 0 ? (
        <EmptyState icon={FolderOpen} title={t('projects.none')} description={t('projects.noneHint')} />
      ) : null}
      {list && list.length > 0 ? (
        <table className="ff-table">
          <thead>
            <tr>
              <th>{t('common.name')}</th>
              <th>{t('common.family')}</th>
              <th>{t('common.date')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.ok ? (
                    p.name
                  ) : (
                    <span className="flex items-center gap-1 text-ff-err">
                      <AlertTriangle size={12} /> {p.name} — {p.error}
                    </span>
                  )}
                </td>
                <td className="font-mono text-ff-dim">{p.fractal || '—'}</td>
                <td className="font-mono text-ff-dim">
                  {p.modified ? new Date(p.modified * 1000).toLocaleString() : '—'}
                </td>
                <td className="whitespace-nowrap text-right">
                  <Button
                    size="xs"
                    variant="primary"
                    disabled={!p.ok}
                    onClick={() => {
                      const go = () => void openProject(p.id);
                      if (project.dirty)
                        askConfirm({
                          title: t('projects.discardTitle'),
                          message: t('projects.discard'),
                          onConfirm: go
                        });
                      else go();
                    }}
                  >
                    {t('common.open')}
                  </Button>{' '}
                  <IconButton
                    icon={Download}
                    label={t('common.download')}
                    disabled={!p.ok}
                    onClick={() =>
                      void downloadUrl(api.projectExportUrl(p.id), `${p.id}.fractalforge.json`).catch((e: unknown) =>
                        notify(errorText(e), 'err')
                      )
                    }
                  />
                  <IconButton
                    icon={Trash2}
                    label={t('common.delete')}
                    onClick={() =>
                      askConfirm({
                        title: `${t('common.delete')}: ${p.name}`,
                        message: t('common.deleteConfirm'),
                        onConfirm: () => {
                          api
                            .deleteProject(p.id)
                            .then(() => setList((prev) => (prev ?? []).filter((x) => x.id !== p.id)))
                            .catch((e: unknown) => notify(errorText(e), 'err'));
                        }
                      })
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </Modal>
  );
}
