/** Strip of server-rendered thumbnails at evenly spaced times; click to seek. */
import { useEffect, useMemo } from 'react';
import type { Keyframe } from '../../api/types';
import { cn } from '../../lib/cn';
import { timeKey } from './frameCache';
import { formatTime, thumbnailTimes } from './timelineMath';
import { useFrameCache } from './useFrameCache';
import type { Translate } from '../../lib/i18n';

type T = Translate;

const TW = 128;
const TH = 96;

export default function ThumbStrip({
  keyframes,
  duration,
  fps,
  count,
  current,
  onSeek,
  t
}: {
  keyframes: Keyframe[];
  duration: number;
  fps: number;
  count: number;
  current: number;
  onSeek: (time: number) => void;
  t: T;
}) {
  const { cache } = useFrameCache(keyframes, TW, TH, 2); // re-renders when a thumbnail arrives
  const times = useMemo(() => thumbnailTimes(duration, fps, count), [duration, fps, count]);

  useEffect(() => {
    if (!cache) return;
    for (const tm of times) cache.request(tm).catch(() => undefined);
  }, [cache, times]);

  return (
    <div className="flex gap-1 overflow-x-auto px-2 py-1.5 ff-scroll" role="list" aria-label={t('anim.thumbs')}>
      {times.map((tm, i) => {
        const url = cache?.get(tm);
        const err = cache?.errors.get(timeKey(tm));
        const next = times[i + 1] ?? Infinity;
        const active = current >= tm - 1e-9 && current < next - 1e-9;
        return (
          <button
            key={tm}
            type="button"
            role="listitem"
            onClick={() => onSeek(tm)}
            title={`${t('anim.seekTo')} ${formatTime(tm, 3)}`}
            className={cn(
              'relative shrink-0 overflow-hidden border bg-black',
              active ? 'border-ff-cyan' : 'border-ff-line hover:border-ff-mute'
            )}
            style={{ width: 88, height: 66 }}
          >
            {url ? <img src={url} alt="" draggable={false} className="h-full w-full object-cover" /> : null}
            {!url && !err ? <span className="ff-pulse absolute inset-0 bg-ff-raise/40" /> : null}
            {err ? (
              <span className="absolute inset-0 flex items-center justify-center text-[10px] text-ff-err" title={err}>
                ×
              </span>
            ) : null}
            <span className="absolute bottom-0 left-0 bg-black/70 px-1 font-mono text-[9px] text-ff-ink">
              {formatTime(tm, 2)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
