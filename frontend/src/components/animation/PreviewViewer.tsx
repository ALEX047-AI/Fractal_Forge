/**
 * Preview viewer. Shows the server-rendered frame for exactly the time it is
 * labelled with; while the wanted frame is still being computed the previous
 * frame stays visible (dimmed) under its own time label.
 */
import { AlertTriangle, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isAbort, errorText } from '../../api/client';
import type { FrameCache } from './frameCache';
import { timeKey } from './frameCache';
import { formatTime } from './timelineMath';
import type { Translate } from '../../lib/i18n';

type T = Translate;

interface Props {
  cache: FrameCache | null;
  version: number;
  want: number;
  width: number;
  height: number;
  t: T;
}

export default function PreviewViewer({ cache, version, want, width, height, t }: Props) {
  const [shown, setShown] = useState<{ time: number; url: string; cache: FrameCache } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!cache) {
      setShown(null);
      return undefined;
    }
    const url = cache.get(want);
    if (url) {
      setShown({ time: want, url, cache });
      setError(null);
      return undefined;
    }
    let alive = true;
    cache.dropQueued((tm) => Math.abs(tm - want) < 1e-6 || tm > want); // keep playback prefetch ahead
    cache
      .request(want, true)
      .then((u) => {
        if (alive) {
          setShown({ time: want, url: u, cache });
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (alive && !isAbort(e)) setError(errorText(e));
      });
    return () => {
      alive = false;
    };
  }, [cache, want, version]);

  // a frame from a previous cache (other keyframes / resolution) must never be shown
  const valid = shown?.cache === cache ? shown : null;
  const pending = !valid || timeKey(valid.time) !== timeKey(want);

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-black/60">
      <div className="relative max-h-full max-w-full" style={{ aspectRatio: `${width} / ${height}`, height: '100%' }}>
        {valid ? (
          <img
            src={valid.url}
            alt={t('anim.preview.alt', { time: formatTime(valid.time, 3) })}
            draggable={false}
            className={`h-full w-full select-none object-contain transition-opacity ${pending ? 'opacity-60' : ''}`}
          />
        ) : (
          <div className="ff-pulse h-full w-full bg-ff-raise/30" />
        )}
        {valid ? (
          <div className="pointer-events-none absolute left-2 top-2 border border-ff-line/70 bg-ff-bg/85 px-1.5 py-0.5 font-mono text-[10px] text-ff-ink">
            t = {formatTime(valid.time, 3)}
          </div>
        ) : null}
        {pending && !error ? (
          <div className="pointer-events-none absolute right-2 top-2 flex items-center gap-1 border border-ff-line/70 bg-ff-bg/85 px-1.5 py-0.5 text-[10px] text-ff-dim">
            <Loader2 size={10} className="animate-spin" /> {t('anim.preview.rendering', { time: formatTime(want, 3) })}
          </div>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="absolute inset-x-2 bottom-2 flex items-start gap-1.5 border border-ff-err/40 bg-ff-bg/90 px-2 py-1 text-[11px] text-ff-err"
          >
            <AlertTriangle size={12} className="mt-[1px] shrink-0" /> {t('anim.preview.error')}: {error}
          </div>
        ) : null}
      </div>
    </div>
  );
}
