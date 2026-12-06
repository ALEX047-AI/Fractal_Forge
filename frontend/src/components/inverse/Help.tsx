/** Short method description of Inverse Fractal Design. */
import { BookOpen } from 'lucide-react';
import { useFF } from '../../lib/store';

const ITEMS = ['what', 'masks', 'search', 'loss', 'candidates', 'mirror', 'reproducible'] as const;

export default function Help() {
  const { t } = useFF();
  return (
    <section className="border border-ff-line bg-ff-panel px-2.5 py-2">
      <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ff-mute">
        <BookOpen size={12} aria-hidden /> {t('inverse.help.title')}
      </div>
      <ul className="list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-ff-dim">
        {ITEMS.map((k) => (
          <li key={k}>{t(`inverse.help.${k}`)}</li>
        ))}
      </ul>
      <p className="mt-1.5 text-[10.5px] text-ff-mute">{t('inverse.help.keys')}</p>
    </section>
  );
}
