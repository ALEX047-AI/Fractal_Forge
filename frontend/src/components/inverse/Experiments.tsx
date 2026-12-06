/** Saved inverse experiments (stored on the server): list, open, CSV, delete. */
import { useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, FileSpreadsheet, RefreshCw, Trash2 } from 'lucide-react';
import { downloadUrl, errorText } from '../../api/client';
import { inverseApi, type ExperimentDoc, type ExperimentSummary } from '../../api/inverse';
import { useFF } from '../../lib/store';
import { IconButton, Note } from '../ui';
import { fmtPct, slugify } from './lib';

function fmtDate(v: number | string, lang: string): string {
  const d = typeof v === 'number' ? new Date(v < 1e12 ? v * 1000 : v) : new Date(v);
  return Number.isNaN(d.getTime())
    ? String(v)
    : d.toLocaleString(lang === 'en' ? 'en-GB' : 'ru-RU', { dateStyle: 'short', timeStyle: 'short' });
}

export default function Experiments({
  refreshKey,
  onOpen
}: {
  refreshKey: number;
  onOpen: (doc: ExperimentDoc) => void;
}) {
  const { t, lang, askConfirm, notify } = useFF();
  const [list, setList] = useState<ExperimentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setList(await inverseApi.experiments());
    } catch (e) {
      setError(errorText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const open = async (id: string) => {
    setBusy(id);
    try {
      onOpen(await inverseApi.experiment(id));
    } catch (e) {
      notify(errorText(e), 'err');
    } finally {
      setBusy(null);
    }
  };
  const csv = async (x: ExperimentSummary) => {
    try {
      await downloadUrl(inverseApi.experimentCsvUrl(x.id), `inverse_${slugify(x.name)}.csv`);
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };
  const remove = (x: ExperimentSummary) =>
    askConfirm({
      title: t('inverse.exp.deleteTitle'),
      message: x.name,
      danger: true,
      confirmLabel: t('common.delete'),
      onConfirm: () => {
        inverseApi
          .deleteExperiment(x.id)
          .then(() => setList((prev) => (prev ?? []).filter((e) => e.id !== x.id)))
          .catch((e: unknown) => notify(errorText(e), 'err'));
      }
    });

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
          {t('inverse.exp.title')} ({list?.length ?? 0})
        </h3>
        <IconButton icon={RefreshCw} size={12} label={t('inverse.exp.refresh')} onClick={() => void load()} />
      </div>
      {error ? <Note tone="err">{error}</Note> : null}
      {list && !list.length ? (
        <p className="text-[10.5px] leading-relaxed text-ff-mute">{t('inverse.exp.empty')}</p>
      ) : null}
      {(list || []).map((x) => (
        <div key={x.id} className="border border-ff-line bg-ff-bg/50 px-2 py-1.5">
          <div className="truncate text-[11px] text-ff-ink" title={x.name}>
            {x.name}
          </div>
          <div className="font-mono text-[9.5px] text-ff-mute">
            {fmtDate(x.created, lang)} · {x.best_family || '—'} · IoU {fmtPct(x.best_iou, 1)}
          </div>
          <div className="mt-0.5 flex gap-0.5">
            <IconButton
              icon={ArrowUpRight}
              size={12}
              label={t('inverse.exp.open')}
              disabled={busy === x.id}
              onClick={() => void open(x.id)}
            />
            <IconButton icon={FileSpreadsheet} size={12} label={t('inverse.exp.csv')} onClick={() => void csv(x)} />
            <IconButton icon={Trash2} size={12} label={t('common.delete')} onClick={() => remove(x)} />
          </div>
        </div>
      ))}
    </div>
  );
}
