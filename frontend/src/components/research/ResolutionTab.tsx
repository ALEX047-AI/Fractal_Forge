/** Research Lab · Resolution study: the same object measured on rasters of increasing size. */
import { useState } from 'react';
import { Layers, Play, Plus, X } from 'lucide-react';
import { api } from '../../api/client';
import type { ResearchTarget } from '../../api/types';
import { useFF } from '../../lib/store';
import { Button, Chip, EmptyState, Field, NumberInput, Note } from '../ui';
import { addResolution, type ResolutionResult } from './lib';
import { ConfigSection, Hint, JobBar, Methodology, SourceField, TargetField, Workspace } from './parts';
import { useSourceParams, type SourceId } from './hooks';
import StudyActions from './StudyActions';
import { useJob } from './useJob';
import { ResolutionView } from './views';

export default function ResolutionTab() {
  const { t, label, spec } = useFF();
  const [source, setSource] = useState<SourceId>('studio');
  const [target, setTarget] = useState<ResearchTarget>('boundary');
  const [offsets, setOffsets] = useState(1);
  const [list, setList] = useState<number[]>([128, 256, 512, 1024]);
  const [draft, setDraft] = useState(2048);
  const [body, setBody] = useState<Record<string, unknown> | null>(null);
  const [runName, setRunName] = useState('');
  const [result, setResult] = useState<ResolutionResult | null>(null);
  const job = useJob<ResolutionResult>();
  const params = useSourceParams(source);

  const add = () => {
    const next = addResolution(list, draft);
    if (next) setList(next);
  };
  const canAdd = addResolution(list, draft) !== null;

  const run = async () => {
    const b = { kind: 'resolution', params, target, resolutions: list, offsets };
    const n = `${t('research.tab.resolution')} · ${label(spec(params.fractal)?.name) || params.fractal} · ${t(`research.target.${target}`)}`;
    const final = await job.run(() => api.researchJob(b));
    if (final?.status === 'completed' && final.result) {
      setResult(final.result);
      setBody(b);
      setRunName(n);
    }
  };

  const config = (
    <>
      <ConfigSection title={t('research.cfg.object')}>
        <SourceField value={source} onChange={setSource} />
        <TargetField value={target} onChange={setTarget} />
      </ConfigSection>
      <ConfigSection title={t('research.res.list')}>
        <div className="flex flex-wrap gap-1">
          {list.map((r) => (
            <Chip key={r} tone="accent">
              {r}
              <button
                type="button"
                aria-label={t('common.remove')}
                title={t('common.remove')}
                disabled={list.length <= 1}
                onClick={() => setList(list.filter((x) => x !== r))}
                className="text-ff-accent/80 hover:text-ff-err disabled:opacity-40"
              >
                <X size={10} />
              </button>
            </Chip>
          ))}
        </div>
        <div className="flex items-end gap-1.5">
          <div className="flex-1">
            <Field label={t('research.res.add')} hint="64–4096">
              <NumberInput
                value={draft}
                onChange={setDraft}
                min={64}
                max={4096}
                integer
                step={64}
                ariaLabel={t('research.res.add')}
              />
            </Field>
          </div>
          <Button
            size="sm"
            icon={Plus}
            onClick={add}
            disabled={!canAdd}
            title={canAdd ? t('common.add') : t('research.res.addInvalid')}
          >
            {t('common.add')}
          </Button>
        </div>
        <Hint>{t('research.res.help')}</Hint>
        <Field label={t('research.offsets')} hint="1–8">
          <NumberInput
            value={offsets}
            onChange={setOffsets}
            min={1}
            max={8}
            integer
            ariaLabel={t('research.offsets')}
          />
        </Field>
      </ConfigSection>
      <ConfigSection title={t('research.cfg.run')}>
        <Button
          variant="primary"
          size="md"
          className="w-full"
          icon={Play}
          onClick={run}
          disabled={job.running || !list.length}
        >
          {t('research.runStudy')}
        </Button>
        <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      {result && body ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border border-ff-line bg-ff-panel px-2.5 py-1.5">
            <span className="text-[11.5px] text-ff-ink">{runName}</span>
            <StudyActions result={result} body={body} name={runName} />
          </div>
          <ResolutionView result={result} />
          <Note>{t('research.res.note')}</Note>
        </>
      ) : (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState icon={Layers} title={t('research.res.emptyTitle')} description={t('research.res.emptyText')} />
        </section>
      )}
      <Methodology />
    </Workspace>
  );
}
