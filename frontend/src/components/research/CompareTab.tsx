/** Research Lab · Compare: up to 8 structures measured with identical settings. */
import { useState } from 'react';
import { GitCompare, Play, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import type { FractalParams, ResearchTarget } from '../../api/types';
import { paramsForFamily } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { Button, EmptyState, Field, IconButton, Note, Select, TextInput } from '../ui';
import type { CompareResult } from './lib';
import { ConfigSection, Hint, JobBar, Methodology, TargetField, Workspace } from './parts';
import StudyActions from './StudyActions';
import { useJob } from './useJob';
import { CompareView } from './views';

interface Item {
  key: string;
  label: string;
  target: ResearchTarget;
  params: FractalParams;
}

const MAX_ITEMS = 8;
const SIZES = [256, 512, 768, 1024, 1536, 2048];

export default function CompareTab() {
  const { t, label, catalog, spec, params, bookmarks } = useFF();
  const [items, setItems] = useState<Item[]>([]);
  const [pick, setPick] = useState('studio');
  const [target, setTarget] = useState<ResearchTarget>('boundary');
  const [size, setSize] = useState(768);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [run, setRun] = useState<{ body: Record<string, unknown>; name: string } | null>(null);
  const job = useJob<CompareResult>();

  const options = [
    {
      value: 'studio',
      label: `${t('research.source.studio')} · ${label(spec(params.fractal)?.name) || params.fractal}`
    },
    ...bookmarks.map((b) => ({ value: `bm:${b.id}`, label: `${t('research.cmp.bookmark')} · ${b.name}` })),
    ...(catalog?.fractals || []).map((f) => ({
      value: `fam:${f.id}`,
      label: `${t('research.cmp.reference')} · ${label(f.name)}`
    }))
  ];

  const add = () => {
    if (items.length >= MAX_ITEMS) return;
    let p: FractalParams | null = null;
    let name = '';
    if (pick === 'studio') {
      p = params;
      name = `${t('research.source.studio')}: ${label(spec(params.fractal)?.name) || params.fractal}`;
    } else if (pick.startsWith('bm:')) {
      const b = bookmarks.find((x) => `bm:${x.id}` === pick);
      if (b) {
        p = b.params;
        name = b.name;
      }
    } else if (pick.startsWith('fam:')) {
      const s = spec(pick.slice(4) as FractalParams['fractal']);
      if (s) {
        p = paramsForFamily(s);
        name = label(s.name);
      }
    }
    if (!p) return;
    const key = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setItems((prev) => [...prev, { key, label: name, target, params: { ...p } }]);
  };

  const update = (key: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const start = async () => {
    const body = {
      kind: 'compare',
      size,
      target,
      items: items.map((it) => ({ ...it.params, label: it.label.trim() || it.params.fractal, target: it.target }))
    };
    const name = `${t('research.tab.compare')} · ${items.map((i) => i.label).join(' / ')}`.slice(0, 120);
    const final = await job.run(() => api.researchJob(body));
    if (final?.status === 'completed' && final.result) {
      setResult(final.result);
      setRun({ body, name });
    }
  };

  const config = (
    <>
      <ConfigSection
        title={t('research.cmp.items')}
        right={
          <span className="font-mono text-[10px] text-ff-mute">
            {items.length}/{MAX_ITEMS}
          </span>
        }
      >
        <div className="flex items-end gap-1.5">
          <div className="min-w-0 flex-1">
            <Field label={t('research.cmp.addFrom')}>
              <Select value={pick} onChange={setPick} options={options} ariaLabel={t('research.cmp.addFrom')} />
            </Field>
          </div>
          <Button
            size="sm"
            icon={Plus}
            onClick={add}
            disabled={items.length >= MAX_ITEMS}
            title={items.length >= MAX_ITEMS ? t('research.cmp.max') : t('common.add')}
          >
            {t('common.add')}
          </Button>
        </div>
        {!bookmarks.length ? <Hint>{t('research.cmp.noBookmarks')}</Hint> : null}
        {items.length ? (
          <div className="space-y-1">
            {items.map((it) => (
              <div key={it.key} className="space-y-1 border border-ff-line bg-ff-bg/50 p-1.5">
                <div className="flex items-center gap-1">
                  <TextInput
                    value={it.label}
                    onChange={(e) => update(it.key, { label: e.target.value })}
                    aria-label={t('research.cmp.label')}
                    maxLength={60}
                  />
                  <IconButton
                    icon={Trash2}
                    label={t('common.remove')}
                    onClick={() => setItems((prev) => prev.filter((x) => x.key !== it.key))}
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-ff-mute">
                    {it.params.fractal} · it={it.params.max_iter}
                  </span>
                  <Select
                    value={it.target}
                    onChange={(v) => update(it.key, { target: v })}
                    className="w-[120px]"
                    ariaLabel={t('research.target')}
                    options={(['boundary', 'set', 'exterior'] as ResearchTarget[]).map((o) => ({
                      value: o,
                      label: t(`research.target.${o}`)
                    }))}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <Hint>{t('research.cmp.emptyList')}</Hint>
        )}
      </ConfigSection>
      <ConfigSection title={t('research.cfg.raster')}>
        <TargetField
          value={target}
          onChange={(v) => {
            setTarget(v);
            setItems((prev) => prev.map((it) => ({ ...it, target: v })));
          }}
        />
        <Hint>{t('research.cmp.targetHint')}</Hint>
        <Field label={t('research.resolution')}>
          <Select
            value={String(size)}
            onChange={(v) => setSize(Number(v))}
            ariaLabel={t('research.resolution')}
            options={SIZES.map((s) => ({ value: String(s), label: `${s} × ${s}` }))}
          />
        </Field>
      </ConfigSection>
      <ConfigSection title={t('research.cfg.run')}>
        <Button
          variant="primary"
          size="md"
          className="w-full"
          icon={Play}
          onClick={start}
          disabled={job.running || !items.length}
          title={!items.length ? t('research.cmp.needItems') : undefined}
        >
          {t('research.runStudy')}
        </Button>
        <JobBar job={job.job} running={job.running} error={job.error} onStop={job.stop} />
      </ConfigSection>
    </>
  );

  return (
    <Workspace config={config}>
      {result && run ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 border border-ff-line bg-ff-panel px-2.5 py-1.5">
            <span className="min-w-0 truncate text-[11.5px] text-ff-ink">{run.name}</span>
            <StudyActions result={result} body={run.body} name={run.name} />
          </div>
          <CompareView result={result} />
          <Note>{t('research.cmp.note')}</Note>
        </>
      ) : (
        <section className="border border-ff-line bg-ff-panel">
          <EmptyState
            icon={GitCompare}
            title={t('research.cmp.emptyTitle')}
            description={t('research.cmp.emptyText')}
          />
        </section>
      )}
      <Methodology />
    </Workspace>
  );
}
