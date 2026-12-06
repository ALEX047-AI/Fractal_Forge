/** Research Lab · Saved studies: open, verify reproducibility, export, delete and compare. */
import { downloadUrl, errorText } from '../../api/client';
import { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  FileJson,
  FileSpreadsheet,
  GitCompare,
  RefreshCw,
  ShieldCheck,
  Trash2,
  XCircle
} from 'lucide-react';
import { useFF } from '../../lib/store';
import { Button, Chip, EmptyState, IconButton, Note } from '../ui';
import { cn } from '../../lib/cn';
import { batchApi } from './batchApi';
import type { RecomputeReport, Study, StudyCompareResult, StudySummary } from './batchLib';
import { toggleSelection } from './batchLib';
import { BatchResultView, StudyCompareView } from './batchViews';
import { useParamsText } from './hooks';
import { STUDIES_CHANGED } from './BatchTab';
import { fmt } from './lib';
import { ConfigSection, Hint, Methodology, Workspace } from './parts';

export default function StudiesTab() {
  const { t, lang, askConfirm, notify } = useFF();
  const paramsText = useParamsText();
  const [list, setList] = useState<StudySummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Study | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [view, setView] = useState<'study' | 'compare'>('study');
  const [cmp, setCmp] = useState<StudyCompareResult | null>(null);
  const [repro, setRepro] = useState<RecomputeReport | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const got = await batchApi.studies();
      const l = Array.isArray(got) ? got : [];
      setList(l);
      setSelected((sel) => sel.filter((id) => l.some((s) => s.id === id)));
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const h = () => void refresh();
    window.addEventListener(STUDIES_CHANGED, h);
    return () => window.removeEventListener(STUDIES_CHANGED, h);
  }, [refresh]);

  const openStudy = async (id: string) => {
    setBusy(true);
    setRepro(null);
    try {
      setOpen(await batchApi.study(id));
      setView('study');
    } catch (e) {
      notify(errorText(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!open) return;
    setBusy(true);
    try {
      setRepro(await batchApi.recompute(open.id));
    } catch (e) {
      notify(errorText(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const compare = async () => {
    setBusy(true);
    try {
      setCmp(await batchApi.compare(selected));
      setView('compare');
    } catch (e) {
      notify(errorText(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const remove = (s: StudySummary) =>
    askConfirm({
      title: t('research.studies.deleteTitle'),
      message: s.name,
      danger: true,
      confirmLabel: t('common.delete'),
      onConfirm: () => {
        batchApi
          .remove(s.id)
          .then(async () => {
            if (open?.id === s.id) setOpen(null);
            setCmp((c) => (c?.studies.some((x) => x.id === s.id) ? null : c));
            await refresh();
          })
          .catch((e: unknown) => notify(errorText(e), 'err'));
      }
    });

  const download = async (url: string, fallback: string) => {
    try {
      await downloadUrl(url, fallback);
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };

  const date = (ts: number | null | undefined) =>
    ts ? new Date(ts * 1000).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-GB') : '—';

  const config = (
    <>
      <ConfigSection
        title={t('research.studies.list')}
        right={
          <IconButton
            icon={RefreshCw}
            label={t('research.studies.refresh')}
            size={12}
            onClick={refresh}
            disabled={loading}
          />
        }
      >
        {error ? <Note tone="err">{error}</Note> : null}
        {list.length ? (
          <ul className="space-y-1">
            {list.map((s) => (
              <li
                key={s.id}
                className={cn(
                  'border bg-ff-bg/50 p-1.5',
                  open?.id === s.id && view === 'study' ? 'border-ff-accent' : 'border-ff-line'
                )}
              >
                <div className="flex items-start gap-1.5">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={selected.includes(s.id)}
                    disabled={!s.ok}
                    aria-label={`${t('research.studies.select')}: ${s.name}`}
                    onChange={() => setSelected((sel) => toggleSelection(sel, s.id))}
                  />
                  <button
                    type="button"
                    className="min-w-0 flex-1 text-left"
                    disabled={!s.ok}
                    onClick={() => openStudy(s.id)}
                  >
                    <div className="truncate text-[11px] text-ff-ink" title={s.name}>
                      {s.name}
                    </div>
                    <div className="font-mono text-[9.5px] text-ff-mute">
                      {s.ok
                        ? `${s.images} ${t('research.studies.imgShort')} · D̄ ${fmt(s.mean, 3)} · ${date(s.created)}`
                        : s.error}
                    </div>
                  </button>
                  <IconButton icon={Trash2} label={t('common.delete')} size={12} onClick={() => remove(s)} />
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Hint>{loading ? t('research.studies.loading') : t('research.studies.none')}</Hint>
        )}
      </ConfigSection>
      <ConfigSection title={t('research.studies.compare')}>
        <Hint>{t('research.studies.compareHint')}</Hint>
        <Button
          variant="primary"
          size="md"
          className="w-full"
          icon={GitCompare}
          onClick={compare}
          disabled={busy || selected.length < 2}
        >
          {t('research.studies.compareN', { n: selected.length })}
        </Button>
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      {view === 'compare' && cmp ? (
        <StudyCompareView result={cmp} />
      ) : open ? (
        <>
          <section className="space-y-1.5 border border-ff-line bg-ff-panel px-2.5 py-1.5">
            <div className="flex flex-wrap items-center gap-1">
              <Button size="xs" variant="ghost" icon={ShieldCheck} onClick={verify} disabled={busy}>
                {t('research.studies.verify')}
              </Button>
              <Button
                size="xs"
                variant="ghost"
                icon={FileSpreadsheet}
                onClick={() => download(batchApi.studyCsvUrl(open.id), 'study.csv')}
              >
                CSV
              </Button>
              <Button
                size="xs"
                variant="ghost"
                icon={FileJson}
                onClick={() => download(batchApi.studyJsonUrl(open.id, false), 'study.json')}
              >
                JSON
              </Button>
              <Button
                size="xs"
                variant="ghost"
                icon={FileJson}
                onClick={() => download(batchApi.studyJsonUrl(open.id, true), 'study_images.json')}
              >
                {t('research.studies.jsonImages')}
              </Button>
              <span className="ml-auto font-mono text-[10px] text-ff-mute">
                {open.id} · {open.engine} · {date(open.created)}
              </span>
            </div>
            <div className="text-[10.5px] text-ff-mute">
              {t('research.studies.params')}: {paramsText(open.params)}
            </div>
            {repro ? (
              <Note tone={repro.identical ? 'ok' : 'err'}>
                <div className="mb-0.5 flex items-center gap-1 font-medium">
                  {repro.identical ? <CheckCircle2 size={12} aria-hidden /> : <XCircle size={12} aria-hidden />}
                  {repro.identical ? t('research.studies.reproOk') : t('research.studies.reproFail')}
                </div>
                <table className="ff-table">
                  <thead>
                    <tr>
                      <th>{t('research.batch.file')}</th>
                      <th className="num">{t('research.exp.storedD')}</th>
                      <th className="num">{t('research.studies.fromSource')}</th>
                      <th className="num">{t('research.studies.fromMask')}</th>
                      <th>{t('research.studies.maskSame')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {repro.rows.map((r) => (
                      <tr key={r.index}>
                        <td>{r.label}</td>
                        <td className="num">{r.stored.toPrecision(15)}</td>
                        <td className="num">{r.from_source.toPrecision(15)}</td>
                        <td className="num">{r.from_mask.toPrecision(15)}</td>
                        <td>
                          {r.mask_identical && r.rows_identical ? (
                            <Chip tone="ok">{t('common.yes')}</Chip>
                          ) : (
                            <Chip tone="err">{t('common.no')}</Chip>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Note>
            ) : null}
          </section>
          <BatchResultView
            title={open.name}
            rows={open.rows}
            aggregate={open.aggregate}
            failed={open.failed}
            params={open.params}
            maskSrc={(r) => (r.files ? batchApi.fileUrl(open.id, r.index, 'mask') : undefined)}
          />
        </>
      ) : (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState
            icon={Archive}
            title={t('research.studies.emptyTitle')}
            description={t('research.studies.emptyText')}
          />
        </section>
      )}
      <Methodology extra={<li>{t('research.studies.methodRepro')}</li>} />
    </Workspace>
  );
}
