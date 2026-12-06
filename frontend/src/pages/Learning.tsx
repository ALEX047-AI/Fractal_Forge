import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CheckCircle2, Circle, GraduationCap } from 'lucide-react';
import BoxCountDemo from '../components/learning/BoxCountDemo';
import { GEOMETRIC_OPTIONS, NATURAL_OPTIONS } from '../components/learning/boxCountOptions';
import { DimensionTable, ExamplesDemo } from '../components/learning/CatalogDemos';
import JuliaDemo from '../components/learning/JuliaDemo';
import { IterationsDemo, PrecisionDemo } from '../components/learning/NumericsDemos';
import OrbitDemo from '../components/learning/OrbitDemo';
import RecursionDemo from '../components/learning/RecursionDemo';
import ZoomDemo from '../components/learning/ZoomDemo';
import { READ_KEY, TOPICS, topicById, type DemoId } from '../components/learning/content';
import { Button, Chip, Select } from '../components/ui';
import { cn } from '../lib/cn';
import { useFF } from '../lib/store';

function loadRead(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(READ_KEY) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function Demo({ id }: { id: DemoId }) {
  const { t } = useFF();
  switch (id) {
    case 'examples':
      return <ExamplesDemo />;
    case 'zoom':
      return <ZoomDemo />;
    case 'orbit':
      return <OrbitDemo />;
    case 'recursion':
      return <RecursionDemo />;
    case 'julia':
      return <JuliaDemo />;
    case 'dimtable':
      return <DimensionTable />;
    case 'boxcount':
      return <BoxCountDemo options={GEOMETRIC_OPTIONS} title={t('learn.box.title')} />;
    case 'natural':
      return <BoxCountDemo options={NATURAL_OPTIONS} title={t('learn.box.naturalTitle')} />;
    case 'iterations':
      return <IterationsDemo />;
    case 'precision':
      return <PrecisionDemo />;
    default:
      return null;
  }
}

export default function Learning() {
  const { t, label, lang } = useFF();
  const [search, setSearch] = useSearchParams();
  const topic = topicById(search.get('topic'));
  const index = TOPICS.findIndex((x) => x.id === topic.id);
  const [read, setRead] = useState<string[]>(loadRead);

  useEffect(() => {
    try {
      localStorage.setItem(READ_KEY, JSON.stringify(read));
    } catch {
      /* storage unavailable: progress is kept for this session only */
    }
  }, [read]);

  const go = (id: string) => {
    setSearch({ topic: id }, { replace: false });
    document.getElementById('ff-learn-article')?.scrollTo({ top: 0 });
  };
  const isRead = read.includes(topic.id);
  const toggleRead = () =>
    setRead((prev) => (prev.includes(topic.id) ? prev.filter((x) => x !== topic.id) : [...prev, topic.id]));

  return (
    <div className="flex h-full min-h-0 flex-col md:flex-row">
      <aside className="hidden w-[226px] shrink-0 flex-col border-r border-ff-line bg-ff-panel md:flex">
        <div className="flex h-8 items-center justify-between border-b border-ff-line px-2.5">
          <span className="text-[10.5px] uppercase tracking-[0.08em] text-ff-mute">{t('learn.topics')}</span>
          <Chip tone="cyan" title={t('learn.progress')}>
            {read.filter((r) => TOPICS.some((x) => x.id === r)).length}/{TOPICS.length}
          </Chip>
        </div>
        <nav className="ff-scroll min-h-0 flex-1 overflow-y-auto" aria-label={t('learn.topics')}>
          {TOPICS.map((item, i) => {
            const done = read.includes(item.id);
            const active = item.id === topic.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => go(item.id)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex w-full items-start gap-2 border-b border-ff-line/50 px-2.5 py-1.5 text-left transition-colors',
                  active ? 'bg-ff-accent/12' : 'hover:bg-ff-raise'
                )}
              >
                <span className="mt-[3px] shrink-0">
                  {done ? (
                    <CheckCircle2 size={11} className="text-ff-ok" />
                  ) : (
                    <Circle size={11} className="text-ff-mute/60" />
                  )}
                </span>
                <span className="min-w-0">
                  <span className={cn('block truncate text-[11.5px]', active ? 'text-ff-ink' : 'text-ff-dim')}>
                    <span className="mr-1 font-mono text-[9.5px] text-ff-mute">{String(i + 1).padStart(2, '0')}</span>
                    {label(item.title)}
                  </span>
                  <span className="block truncate text-[10px] text-ff-mute">{label(item.summary)}</span>
                </span>
              </button>
            );
          })}
        </nav>
        <div className="border-t border-ff-line px-2.5 py-2 text-[10px] leading-relaxed text-ff-mute">
          {t('learn.sideNote')}
        </div>
      </aside>

      <div className="flex shrink-0 items-center gap-2 border-b border-ff-line bg-ff-panel px-2 py-1.5 md:hidden">
        <GraduationCap size={14} className="text-ff-accent" />
        <Select
          value={topic.id}
          onChange={go}
          ariaLabel={t('learn.topics')}
          className="flex-1"
          options={TOPICS.map((x, i) => ({ value: x.id, label: `${i + 1}. ${label(x.title)}` }))}
        />
      </div>

      <div id="ff-learn-article" className="ff-scroll min-h-0 min-w-0 flex-1 overflow-y-auto">
        <article className="mx-auto w-full max-w-[1020px] px-3 py-3 md:px-5 md:py-4" lang={lang}>
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <Chip tone="accent">
              {String(index + 1).padStart(2, '0')} / {TOPICS.length}
            </Chip>
            <Chip>{t('nav.learning')}</Chip>
            {isRead ? <Chip tone="ok">{t('learn.read')}</Chip> : null}
          </div>
          <h1 className="font-display text-[20px] font-semibold tracking-tight text-ff-ink">{label(topic.title)}</h1>
          <p className="mt-0.5 text-[12px] text-ff-mute">{label(topic.summary)}</p>

          <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div className="space-y-2.5">
              {topic.body.map((p, i) => (
                <p key={i} className="text-[12.5px] leading-relaxed text-ff-dim">
                  {label(p)}
                </p>
              ))}
            </div>
            <aside className="h-fit border border-ff-line bg-ff-panel">
              <div className="border-b border-ff-line px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
                {t('learn.formulas')}
              </div>
              <ul className="space-y-1.5 px-2.5 py-2">
                {topic.formulas.map((f) => (
                  <li key={f} className="font-mono text-[11.5px] leading-snug text-ff-ink">
                    {f}
                  </li>
                ))}
              </ul>
            </aside>
          </div>

          <h2 className="mb-1.5 mt-4 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
            {t('learn.interactive')}
          </h2>
          <div className="space-y-3">
            {topic.demos.map((d) => (
              <Demo key={`${topic.id}-${d}`} id={d} />
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ff-line pt-3">
            <Button icon={ChevronLeft} disabled={index <= 0} onClick={() => go(TOPICS[index - 1].id)}>
              {index > 0 ? label(TOPICS[index - 1].title) : t('learn.prev')}
            </Button>
            <Button variant={isRead ? 'subtle' : 'primary'} icon={isRead ? Circle : CheckCircle2} onClick={toggleRead}>
              {isRead ? t('learn.markUnread') : t('learn.markRead')}
            </Button>
            <Button disabled={index >= TOPICS.length - 1} onClick={() => go(TOPICS[index + 1].id)}>
              {index < TOPICS.length - 1 ? label(TOPICS[index + 1].title) : t('learn.next')}
              <ChevronRight size={13} />
            </Button>
          </div>
        </article>
      </div>
    </div>
  );
}
