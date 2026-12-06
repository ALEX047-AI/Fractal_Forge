import { useState } from 'react';
import { ArrowUpRight, Check, Pencil, Star, Trash2, X } from 'lucide-react';
import Thumb from '../Thumb';
import { Chip, IconButton, TextInput } from '../ui';
import { cn } from '../../lib/cn';
import { useFF } from '../../lib/store';
import { formatZoom } from '../../lib/view';
import type { GalleryItem } from './logic';

export const THUMB_W = 288;
export const THUMB_H = 180;

interface Props {
  item: GalleryItem;
  note?: string;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onRename?: (name: string) => Promise<void> | void;
  onDelete?: () => void;
  busy?: boolean;
}

const SOURCE_TONE = { preset: 'neutral', saved: 'cyan', bookmark: 'accent', discovery: 'ok' } as const;

export default function GalleryCard({ item, note, onOpen, onToggleFavorite, onRename, onDelete, busy }: Props) {
  const { t, label, spec, palettes } = useFF();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const name = label(item.name);
  const family = spec(item.family);
  const palette = palettes.find((p) => p.id === item.color?.palette);
  const span = typeof item.params.span === 'number' ? item.params.span : (family?.view.span ?? 3.4);
  const reference = family?.view.span ?? 3.4;

  const commitRename = async () => {
    const next = draft.trim();
    setEditing(false);
    if (next && next !== name && onRename) await onRename(next);
  };

  return (
    <article className="group flex min-w-0 flex-col border border-ff-line bg-ff-panel transition-colors hover:border-ff-accent/45">
      <button
        type="button"
        onClick={onOpen}
        title={t('common.openInStudio')}
        className="relative block w-full overflow-hidden bg-black"
      >
        {item.thumbnail ? (
          <div className="relative w-full bg-black" style={{ aspectRatio: `${THUMB_W} / ${THUMB_H}` }}>
            <img src={item.thumbnail} alt={name} className="h-full w-full object-cover" draggable={false} />
          </div>
        ) : (
          <Thumb
            params={item.params}
            color={item.color}
            width={THUMB_W}
            height={THUMB_H}
            alt={name}
            className="w-full"
          />
        )}
        <span className="absolute left-1.5 top-1.5">
          <Chip tone={SOURCE_TONE[item.source]} className="bg-ff-panel/85">
            {t(`gal.source.${item.source}`)}
          </Chip>
        </span>
      </button>
      <div className="flex flex-1 flex-col gap-0.5 px-2 py-1.5">
        <div className="flex items-start gap-1">
          {editing ? (
            <div className="flex flex-1 items-center gap-1">
              <TextInput
                autoFocus
                value={draft}
                maxLength={120}
                aria-label={t('gal.rename')}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void commitRename();
                  if (e.key === 'Escape') setEditing(false);
                }}
                className="h-6 py-0"
              />
              <IconButton
                icon={Check}
                label={t('common.save')}
                onClick={() => void commitRename()}
                className="h-6 w-6"
                size={12}
              />
              <IconButton
                icon={X}
                label={t('common.cancel')}
                onClick={() => setEditing(false)}
                className="h-6 w-6"
                size={12}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpen}
              className="min-w-0 flex-1 truncate text-left text-[11.5px] font-medium text-ff-ink hover:text-ff-accent"
              title={name}
            >
              {name}
            </button>
          )}
          {!editing ? (
            <button
              type="button"
              onClick={onToggleFavorite}
              disabled={busy}
              aria-pressed={item.favorite}
              aria-label={item.favorite ? t('gal.unfavorite') : t('common.favorite')}
              title={item.favorite ? t('gal.unfavorite') : t('common.favorite')}
              className="shrink-0 p-0.5 disabled:opacity-40"
            >
              <Star
                size={13}
                className={item.favorite ? 'fill-current text-ff-warn' : 'text-ff-mute hover:text-ff-warn'}
              />
            </button>
          ) : null}
        </div>
        {note ? (
          <p className="line-clamp-2 text-[10.5px] leading-snug text-ff-mute" title={note}>
            {note}
          </p>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-1 pt-1">
          <span className="min-w-0 truncate font-mono text-[10px] text-ff-mute">
            {family ? label(family.name) : item.family}
            {palette ? ` · ${label(palette.name)}` : ''}
            {family && (family.kind === 'escape' || family.kind === 'newton')
              ? ` · ${formatZoom(span, reference)}`
              : ''}
          </span>
          <div className={cn('flex shrink-0 items-center gap-0.5')}>
            {onRename && !editing ? (
              <IconButton
                icon={Pencil}
                label={t('gal.rename')}
                className="h-6 w-6"
                size={11}
                onClick={() => {
                  setDraft(name);
                  setEditing(true);
                }}
              />
            ) : null}
            {onDelete ? (
              <IconButton
                icon={Trash2}
                label={t('common.delete')}
                className="h-6 w-6 hover:text-ff-err"
                size={11}
                onClick={onDelete}
              />
            ) : null}
            <IconButton
              icon={ArrowUpRight}
              label={t('common.openInStudio')}
              className="h-6 w-6"
              size={12}
              onClick={onOpen}
            />
          </div>
        </div>
      </div>
    </article>
  );
}
