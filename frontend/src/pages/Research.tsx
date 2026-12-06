/**
 * Research Lab: reproducible box-counting measurements on fractal rasters and
 * images, studies (resolution / sensitivity / comparison), validation on
 * reference structures, saved experiments, batch image analysis and saved
 * studies (with comparison). All numbers come from the backend.
 */
import { useState } from 'react';
import { FlaskConical } from 'lucide-react';
import BatchTab from '../components/research/BatchTab';
import CompareTab from '../components/research/CompareTab';
import ExperimentsTab from '../components/research/ExperimentsTab';
import ImageTab from '../components/research/ImageTab';
import MeasureTab from '../components/research/MeasureTab';
import ResolutionTab from '../components/research/ResolutionTab';
import SensitivityTab from '../components/research/SensitivityTab';
import StudiesTab from '../components/research/StudiesTab';
import ValidationTab from '../components/research/ValidationTab';
import { Chip, Tabs } from '../components/ui';
import { cn } from '../lib/cn';
import { useFF } from '../lib/store';

type TabId =
  'measure' | 'image' | 'batch' | 'studies' | 'resolution' | 'sensitivity' | 'compare' | 'validation' | 'experiments';
const TABS: TabId[] = [
  'measure',
  'image',
  'batch',
  'studies',
  'resolution',
  'sensitivity',
  'compare',
  'validation',
  'experiments'
];

export default function Research() {
  const { t, experiments, health } = useFF();
  const [tab, setTab] = useState<TabId>('measure');
  // tabs are mounted on first visit and then kept alive, so running work and results survive tab switches
  const [visited, setVisited] = useState<Set<TabId>>(() => new Set<TabId>(['measure']));
  const open = (id: TabId) => {
    setTab(id);
    setVisited((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 flex-wrap items-end gap-x-3 gap-y-1 border-b border-ff-line bg-ff-panel px-2.5 pt-1.5">
        <div className="flex items-center gap-2 pb-1.5">
          <FlaskConical size={14} className="text-ff-accent" aria-hidden />
          <h1 className="text-[12.5px] font-semibold text-ff-ink">{t('nav.research')}</h1>
          <Chip tone="neutral" title={t('research.engineHint')}>
            {health?.engine || '—'}
          </Chip>
        </div>
        <div className="min-w-0 flex-1 [&>div]:border-b-0">
          <Tabs
            value={tab}
            onChange={open}
            items={TABS.map((id) => ({
              value: id,
              label:
                id === 'experiments'
                  ? `${t('research.tab.experiments')} (${experiments.length})`
                  : t(`research.tab.${id}`)
            }))}
          />
        </div>
      </div>
      {TABS.filter((id) => visited.has(id)).map((id) => (
        <div
          key={id}
          className={cn('min-h-0 flex-1 flex-col', tab === id ? 'flex' : 'hidden')}
          role="tabpanel"
          aria-label={t(`research.tab.${id}`)}
        >
          {id === 'measure' ? (
            <MeasureTab />
          ) : id === 'image' ? (
            <ImageTab />
          ) : id === 'batch' ? (
            <BatchTab />
          ) : id === 'studies' ? (
            <StudiesTab />
          ) : id === 'resolution' ? (
            <ResolutionTab />
          ) : id === 'sensitivity' ? (
            <SensitivityTab />
          ) : id === 'compare' ? (
            <CompareTab />
          ) : id === 'validation' ? (
            <ValidationTab />
          ) : (
            <ExperimentsTab />
          )}
        </div>
      ))}
    </div>
  );
}
