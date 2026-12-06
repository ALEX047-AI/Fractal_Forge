import { useCallback, useMemo, useState } from 'react';
import { errorText } from '../api/client';
import { useNavigate } from 'react-router-dom';
import { Bookmark as BookmarkIcon, Compass, Images, Save, Search, Star, X } from 'lucide-react';
import type { ColorParams, FractalId, FractalParams } from '../api/types';
import GalleryCard from '../components/gallery/GalleryCard';
import {
  GALLERY_FILTERS,
  categoryOf,
  filterItems,
  hasFamilyParams,
  presetSourceTag,
  presetToItem,
  resolveColor,
  resolveParams,
  type GalleryFilter,
  type GalleryItem
} from '../components/gallery/logic';
import { PRESETS } from '../components/gallery/presets';
import { Button, Chip, EmptyState, Note, SectionTitle, Tabs, TextInput } from '../components/ui';
import { useFF, type SavedFractal } from '../lib/store';

export default function Gallery() {
  const navigate = useNavigate();
  const ff = useFF();
  const {
    t,
    label,
    spec,
    params,
    project,
    savedFractals,
    saveFractal,
    updateSavedFractal,
    deleteSavedFractal,
    bookmarks,
    removeBookmark,
    renameBookmark,
    discoveries,
    deleteDiscovery,
    loadState,
    askConfirm,
    notify
  } = ff;
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState('');

  const presetFav = useMemo(() => {
    const map = new Map<string, SavedFractal>();
    for (const s of savedFractals) if (s.source?.startsWith('preset:')) map.set(s.source.slice(7), s);
    return map;
  }, [savedFractals]);

  const items = useMemo<GalleryItem[]>(() => {
    const presets = PRESETS.map((p) => presetToItem(p, Boolean(presetFav.get(p.id)?.favorite)));
    const saved: GalleryItem[] = savedFractals.filter(hasFamilyParams).map((s) => ({
      key: `saved-${s.id}`,
      source: 'saved',
      name: [s.name, s.name],
      family: s.params.fractal,
      category: categoryOf(s.params.fractal),
      params: s.params,
      color: s.color,
      favorite: Boolean(s.favorite),
      ts: s.ts || 0,
      refId: s.id
    }));
    const marks: GalleryItem[] = bookmarks.filter(hasFamilyParams).map((b) => ({
      key: `bm-${b.id}`,
      source: 'bookmark',
      name: [b.name, b.name],
      family: b.params.fractal,
      category: categoryOf(b.params.fractal),
      params: b.params,
      color: b.color,
      favorite: false,
      ts: b.ts,
      refId: b.id
    }));
    const disc: GalleryItem[] = discoveries.filter(hasFamilyParams).map((d) => ({
      key: `disc-${d.id}`,
      source: 'discovery',
      name: [d.name, d.name],
      family: d.params.fractal as FractalId,
      category: categoryOf(d.params.fractal),
      params: d.params,
      favorite: false,
      thumbnail: d.thumbnail,
      ts: d.ts,
      refId: d.id
    }));
    return [...presets, ...saved, ...marks, ...disc];
  }, [presetFav, savedFractals, bookmarks, discoveries]);

  // preset-linked library records are shown on their preset card; they are listed separately only under "favourites"
  const linked = useMemo(
    () => new Set(savedFractals.filter((s) => s.source?.startsWith('preset:')).map((s) => s.id)),
    [savedFractals]
  );
  const select = useCallback(
    (f: GalleryFilter, q: string) => {
      // search matches both language variants of the family name
      const familyNames = (fid: FractalId) => {
        const s = spec(fid);
        return s ? [s.name[0], s.name[1]] : [];
      };
      const list = filterItems(items, f, q, familyNames);
      if (f === 'favorites') return list.filter((it) => it.source !== 'preset');
      return list.filter((it) => !(it.source === 'saved' && linked.has(it.refId)));
    },
    [items, linked, spec]
  );
  const visible = useMemo(() => select(filter, query), [select, filter, query]);
  const counts = useMemo(() => Object.fromEntries(GALLERY_FILTERS.map((f) => [f, select(f, '').length])), [select]);

  const open = (item: GalleryItem) => {
    const p = resolveParams(item.params, spec(item.family), params);
    // keep the user's custom formula unless the item itself is a formula view
    const keep =
      item.family === 'formula'
        ? {}
        : { formula: params.formula, formula_mode: params.formula_mode, formula_params: params.formula_params };
    loadState({ ...p, ...keep }, item.color ? resolveColor(item.color) : undefined);
    void navigate('/studio');
  };

  const fullState = (item: GalleryItem): { params: FractalParams; color: ColorParams } => ({
    params: resolveParams(item.params, spec(item.family), params),
    color: resolveColor(item.color)
  });

  const guarded = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      notify(errorText(e), 'err');
    } finally {
      setBusy(null);
    }
  };

  const toggleFavorite = (item: GalleryItem) => {
    if (item.source === 'preset') {
      const rec = presetFav.get(item.refId);
      // a preset favourite is only a marker record: un-starring removes it from the library
      if (rec?.favorite) return guarded(item.key, () => deleteSavedFractal(rec.id));
      if (rec) return guarded(item.key, () => updateSavedFractal({ ...rec, favorite: true }));
      return guarded(item.key, () =>
        saveFractal(label(item.name), { ...fullState(item), favorite: true, source: presetSourceTag(item.refId) })
      );
    }
    if (item.source === 'saved') {
      const rec = savedFractals.find((s) => s.id === item.refId);
      if (!rec) return undefined;
      if (rec.favorite && rec.source?.startsWith('preset:')) return guarded(item.key, () => deleteSavedFractal(rec.id));
      return guarded(item.key, () => updateSavedFractal({ ...rec, favorite: !rec.favorite }));
    }
    // bookmarks and discoveries live in the project; favouriting copies them into the server library
    return guarded(item.key, () =>
      saveFractal(label(item.name), { ...fullState(item), favorite: true, source: item.source })
    );
  };

  const remove = (item: GalleryItem) => {
    const name = label(item.name);
    askConfirm({
      title: t('gal.deleteTitle', { name }),
      message: item.source === 'saved' ? t('gal.deleteSaved') : t('gal.deleteProject'),
      confirmLabel: t('common.delete'),
      danger: true,
      onConfirm: () => {
        if (item.source === 'saved') void deleteSavedFractal(item.refId);
        else if (item.source === 'bookmark') removeBookmark(item.refId);
        else if (item.source === 'discovery') deleteDiscovery(item.refId);
      }
    });
  };

  const rename = async (item: GalleryItem, name: string) => {
    if (item.source === 'saved') {
      const rec = savedFractals.find((s) => s.id === item.refId);
      if (rec) await guarded(item.key, () => updateSavedFractal({ ...rec, name }));
    } else if (item.source === 'bookmark') {
      renameBookmark(item.refId, name);
    }
  };

  const saveCurrent = async () => {
    const rec = await saveFractal(saveName.trim() || project.name);
    if (rec) {
      setSaveOpen(false);
      setSaveName('');
    }
  };

  const notes = useMemo(() => new Map(PRESETS.map((p) => [p.id, p.note])), []);
  const card = (item: GalleryItem) => (
    <GalleryCard
      key={item.key}
      item={item}
      note={item.source === 'preset' ? label(notes.get(item.refId)) : undefined}
      busy={busy === item.key}
      onOpen={() => open(item)}
      onToggleFavorite={() => void toggleFavorite(item)}
      onRename={item.source === 'saved' || item.source === 'bookmark' ? (n) => rename(item, n) : undefined}
      onDelete={item.source === 'preset' ? undefined : () => remove(item)}
    />
  );
  const grid = (list: GalleryItem[]) => (
    <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
      {list.map(card)}
    </div>
  );

  const userGroups: { id: 'saved' | 'bookmark' | 'discovery'; title: string; icon: typeof Star; hint: string }[] = [
    { id: 'saved', title: t('gal.groupSaved'), icon: Star, hint: t('gal.groupSavedHint') },
    {
      id: 'bookmark',
      title: t('gal.groupBookmarks', { name: project.name }),
      icon: BookmarkIcon,
      hint: t('gal.groupBookmarksHint')
    },
    { id: 'discovery', title: t('gal.groupDiscoveries'), icon: Compass, hint: t('gal.groupDiscoveriesHint') }
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex min-h-9 shrink-0 flex-wrap items-center gap-2 border-b border-ff-line bg-ff-panel px-2 py-1">
        <Images size={14} className="text-ff-accent" />
        <h1 className="text-[12px] font-semibold text-ff-ink">{t('nav.gallery')}</h1>
        <Chip>{visible.length}</Chip>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <div className="relative w-[220px] max-w-full">
            <Search size={11} className="pointer-events-none absolute left-1.5 top-1/2 -translate-y-1/2 text-ff-mute" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('gal.search')}
              aria-label={t('gal.search')}
              className="h-7 w-full rounded-[3px] border border-ff-line bg-ff-bg pl-6 pr-6 text-[11.5px] text-ff-ink placeholder:text-ff-mute focus:border-ff-accent/70 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                aria-label={t('common.reset')}
                onClick={() => setQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-ff-mute hover:text-ff-ink"
              >
                <X size={11} />
              </button>
            ) : null}
          </div>
          <Button
            variant="primary"
            icon={Save}
            onClick={() => {
              setSaveName(project.name);
              setSaveOpen((v) => !v);
            }}
          >
            {t('gal.saveCurrent')}
          </Button>
        </div>
      </div>

      {saveOpen ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-ff-line bg-ff-raise/50 px-2 py-1.5">
          <span className="text-[11px] text-ff-mute">{t('gal.saveAs')}</span>
          <TextInput
            autoFocus
            value={saveName}
            maxLength={120}
            onChange={(e) => setSaveName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void saveCurrent();
              if (e.key === 'Escape') setSaveOpen(false);
            }}
            className="h-7 max-w-[320px]"
            aria-label={t('common.name')}
          />
          <Chip>{label(spec(params.fractal)?.name) || params.fractal}</Chip>
          <Button variant="primary" onClick={() => void saveCurrent()}>
            {t('common.save')}
          </Button>
          <Button variant="ghost" onClick={() => setSaveOpen(false)}>
            {t('common.cancel')}
          </Button>
          <span className="text-[10.5px] text-ff-mute">{t('gal.saveHint')}</span>
        </div>
      ) : null}

      <div className="shrink-0 overflow-x-auto px-2 pt-1">
        <Tabs
          value={filter}
          onChange={setFilter}
          items={GALLERY_FILTERS.map((f) => ({ value: f, label: `${t(`gal.filter.${f}`)} · ${counts[f] ?? 0}` }))}
        />
      </div>

      <div className="ff-scroll min-h-0 flex-1 overflow-y-auto p-2">
        {filter === 'user' && !query ? (
          <div className="space-y-4">
            {userGroups.map((g) => {
              const list = visible.filter((it) => it.source === g.id);
              return (
                <section key={g.id}>
                  <SectionTitle right={<span className="text-[10px] text-ff-mute">{list.length}</span>}>
                    <span className="inline-flex items-center gap-1.5">
                      <g.icon size={11} />
                      {g.title}
                    </span>
                  </SectionTitle>
                  {list.length ? grid(list) : <Note>{g.hint}</Note>}
                </section>
              );
            })}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Images}
            title={t('gal.empty')}
            description={filter === 'favorites' ? t('gal.emptyFavorites') : t('gal.emptyHint')}
          />
        ) : (
          grid(visible)
        )}
      </div>
    </div>
  );
}
