/** Research Lab · Validation: the estimator on reference structures with known dimension. */
import { useState } from 'react';
import { FileSpreadsheet, Play, ShieldCheck } from 'lucide-react';
import { api, downloadCsv, errorText } from '../../api/client';
import type { ValidationRow } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, EmptyState, Field, Note, Progress, Select } from '../ui';
import { fmt, fmtSigned, stamp } from './lib';
import { ConfigSection, Hint, Methodology, Workspace } from './parts';

export default function ValidationTab() {
  const { t, label, notify } = useFF();
  const [n, setN] = useState(1024);
  const [data, setData] = useState<{ rows: ValidationRow[]; resolution: number } | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setRunning(true);
    setError(null);
    try {
      const r = await api.validation(n);
      setData({ rows: r.rows, resolution: r.resolution });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setRunning(false);
    }
  };

  const exportCsv = async () => {
    if (!data) return;
    try {
      await downloadCsv(
        data.rows.map((r) => ({
          id: r.id,
          name: label(r.name),
          theory: r.theory,
          formula: r.formula,
          estimate: r.estimate,
          error: r.error,
          r_squared: r.r_squared,
          ci_low: r.ci_low,
          ci_high: r.ci_high,
          fit_min: r.fit_range[0],
          fit_max: r.fit_range[1]
        })),
        `validation_${data.resolution}_${stamp()}.csv`,
        { resolution: data.resolution, method: 'box-counting, OLS on log N vs log 1/s' }
      );
    } catch (e) {
      notify(errorText(e), 'err');
    }
  };

  const config = (
    <>
      <ConfigSection title={t('research.val.config')}>
        <Field label={t('research.resolution')}>
          <Select
            value={String(n)}
            onChange={(v) => setN(Number(v))}
            ariaLabel={t('research.resolution')}
            options={[512, 1024, 2048].map((v) => ({ value: String(v), label: `${v} × ${v}` }))}
          />
        </Field>
        <Hint>{t('research.val.help')}</Hint>
        <Button variant="primary" size="md" className="w-full" icon={Play} onClick={run} disabled={running}>
          {t('research.val.run')}
        </Button>
        {running ? <Progress value={1} tone="cyan" className="ff-pulse" /> : null}
        {running ? <Hint>{t('research.val.running')}</Hint> : null}
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      <Note>{t('research.val.explain')}</Note>
      {error ? (
        <Note tone="err">
          {t('research.error')}: {error}
        </Note>
      ) : null}
      {data ? (
        <section className="border border-ff-line bg-ff-panel">
          <header className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
            <span className="text-[10.5px] font-medium uppercase tracking-[0.08em] text-ff-mute">
              {t('research.val.table', { n: data.resolution })}
            </span>
            <Button size="xs" variant="ghost" icon={FileSpreadsheet} onClick={exportCsv}>
              CSV
            </Button>
          </header>
          <div className="ff-scroll overflow-auto">
            <table className="ff-table">
              <thead>
                <tr>
                  <th>{t('research.val.structure')}</th>
                  <th>{t('research.val.formula')}</th>
                  <th className="num">{t('research.val.theory')}</th>
                  <th className="num">{t('research.dEstimate')}</th>
                  <th className="num">{t('research.val.error')}</th>
                  <th className="num">R²</th>
                  <th className="num">{t('research.ci95')}</th>
                  <th className="num">{t('research.val.ciCovers')}</th>
                  <th className="num">{t('research.val.fitRange')}</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((r) => {
                  const covers = r.ci_low <= r.theory && r.theory <= r.ci_high;
                  return (
                    <tr key={r.id}>
                      <td>{label(r.name)}</td>
                      <td className="font-mono text-[10.5px] text-ff-mute">{r.formula}</td>
                      <td className="num text-ff-ok">{fmt(r.theory)}</td>
                      <td className="num text-ff-accent">{fmt(r.estimate)}</td>
                      <td className={`num ${Math.abs(r.error) > 0.05 ? 'text-ff-warn' : ''}`}>{fmtSigned(r.error)}</td>
                      <td className="num">{fmt(r.r_squared, 5)}</td>
                      <td className="num">
                        [{fmt(r.ci_low, 3)}; {fmt(r.ci_high, 3)}]
                      </td>
                      <td className="num">{covers ? t('common.yes') : t('common.no')}</td>
                      <td className="num">
                        {r.fit_range[0]}–{r.fit_range[1]} px
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-ff-line/60 px-2.5 py-1.5 text-[10.5px] leading-relaxed text-ff-mute">
            {t('research.val.ciNote')}
          </p>
        </section>
      ) : (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState
            icon={ShieldCheck}
            title={t('research.val.emptyTitle')}
            description={t('research.val.emptyText')}
            action={
              <Button variant="primary" size="sm" icon={Play} onClick={run} disabled={running}>
                {t('research.val.run')}
              </Button>
            }
          />
        </section>
      )}
      <Methodology />
    </Workspace>
  );
}
