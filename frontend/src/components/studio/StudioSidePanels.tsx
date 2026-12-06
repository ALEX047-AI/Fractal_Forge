/** Bookmarks ("interesting regions") and action history for the Studio. */
import { useState } from 'react';
import { Check, MapPin, Pencil, Trash2, Undo2, Redo2 } from 'lucide-react';
import { useFF } from '../../lib/store';
import { formatComplex, formatZoom } from '../../lib/view';
import { EmptyState, IconButton, Tabs, TextInput } from '../ui';
import Thumb from '../Thumb';

export default function StudioSidePanels() {
  const {
    t,
    bookmarks,
    loadState,
    removeBookmark,
    renameBookmark,
    askConfirm,
    label,
    spec,
    historyDepth,
    canUndo,
    canRedo,
    undo,
    redo
  } = useFF();
  const [tab, setTab] = useState<'bookmarks' | 'history'>('bookmarks');
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState('');

  return (
    <div className="flex max-h-[42vh] min-h-[160px] flex-col [@media(max-height:820px)]:max-h-[30vh]">
      <div className="px-2.5 pt-1.5">
        <Tabs
          value={tab}
          onChange={setTab}
          items={[
            { value: 'bookmarks', label: `${t('studio.bookmarks')} (${bookmarks.length})` },
            { value: 'history', label: t('studio.history') }
          ]}
        />
      </div>
      <div className="ff-scroll min-h-0 flex-1 overflow-y-auto px-2.5 py-2">
        {tab === 'bookmarks' ? (
          bookmarks.length === 0 ? (
            <EmptyState icon={MapPin} title={t('studio.noBookmarks')} description={t('studio.noBookmarksHint')} />
          ) : (
            <ul className="space-y-1.5">
              {bookmarks.map((b) => (
                <li key={b.id} className="flex gap-2 border border-ff-line bg-ff-bg/50 p-1.5">
                  <button
                    type="button"
                    onClick={() => loadState(b.params, b.color)}
                    className="w-[72px] shrink-0"
                    title={t('studio.goTo')}
                  >
                    <Thumb params={b.params} color={b.color} width={144} height={96} />
                  </button>
                  <div className="min-w-0 flex-1">
                    {editing === b.id ? (
                      <div className="flex items-center gap-1">
                        <TextInput
                          autoFocus
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && name.trim()) {
                              renameBookmark(b.id, name.trim());
                              setEditing(null);
                            }
                          }}
                        />
                        <IconButton
                          icon={Check}
                          label={t('common.save')}
                          onClick={() => {
                            if (name.trim()) renameBookmark(b.id, name.trim());
                            setEditing(null);
                          }}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => loadState(b.params, b.color)}
                        className="block w-full truncate text-left text-[11.5px] text-ff-ink hover:text-ff-accent"
                      >
                        {b.name}
                      </button>
                    )}
                    <div className="truncate font-mono text-[9.5px] text-ff-mute">
                      {label(spec(b.params.fractal)?.name) || b.params.fractal}
                    </div>
                    <div className="truncate font-mono text-[9.5px] text-ff-mute">
                      {formatComplex(b.params.center_x, b.params.center_y, 6)} · {formatZoom(b.params.span)}
                    </div>
                  </div>
                  <div className="flex flex-col">
                    <IconButton
                      icon={Pencil}
                      label={t('studio.rename')}
                      onClick={() => {
                        setEditing(b.id);
                        setName(b.name);
                      }}
                    />
                    <IconButton
                      icon={Trash2}
                      label={t('common.delete')}
                      onClick={() =>
                        askConfirm({ title: `${t('common.delete')}: ${b.name}`, onConfirm: () => removeBookmark(b.id) })
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : (
          <div className="space-y-2 text-[11px] text-ff-dim">
            <p>{t('studio.historyInfo', { n: historyDepth })}</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={undo}
                className="inline-flex items-center gap-1 rounded-[3px] border border-ff-line px-2 py-1 hover:bg-ff-raise disabled:opacity-40"
              >
                <Undo2 size={12} /> {t('top.undo')}
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={redo}
                className="inline-flex items-center gap-1 rounded-[3px] border border-ff-line px-2 py-1 hover:bg-ff-raise disabled:opacity-40"
              >
                <Redo2 size={12} /> {t('top.redo')}
              </button>
            </div>
            <p className="text-ff-mute">{t('studio.historyHint')}</p>
          </div>
        )}
      </div>
    </div>
  );
}
