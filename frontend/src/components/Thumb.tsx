/** Small server-rendered preview image with a module-level cache. */
import { useEffect, useState } from 'react';
import { isAbort, renderImage } from '../api/client';
import type { ColorParams, FractalParams } from '../api/types';
import { DEFAULT_COLOR, sanitizeColor, sanitizeParams } from '../lib/defaults';
import { renderRequest } from '../lib/store';
import { cn } from './ui';

const cache = new Map<string, string>();
const queue: (() => Promise<void>)[] = [];
let running = 0;
const MAX_PARALLEL = 2;

function schedule(task: () => Promise<void>) {
  queue.push(task);
  const pump = () => {
    while (running < MAX_PARALLEL && queue.length) {
      const next = queue.shift()!;
      running += 1;
      next().finally(() => {
        running -= 1;
        pump();
      });
    }
  };
  pump();
}

export default function Thumb({ params, color, width = 240, height = 160, className, alt = '' }: {
  params: Partial<FractalParams>; color?: Partial<ColorParams>; width?: number; height?: number; className?: string; alt?: string;
}) {
  const req = renderRequest(sanitizeParams(params), sanitizeColor(color || DEFAULT_COLOR), width, height, 1);
  const key = JSON.stringify(req);
  const [url, setUrl] = useState<string | null>(cache.get(key) || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (cache.has(key)) {
      setUrl(cache.get(key)!);
      return undefined;
    }
    const ctrl = new AbortController();
    let alive = true;
    schedule(async () => {
      if (!alive) return;
      try {
        const res = await renderImage(req as never, ctrl.signal);
        cache.set(key, res.url);
        if (alive) setUrl(res.url);
      } catch (e) {
        if (!isAbort(e) && alive) setFailed(true);
      }
    });
    return () => {
      alive = false;
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className={cn('relative overflow-hidden bg-black', className)} style={{ aspectRatio: `${width} / ${height}` }}>
      {url ? <img src={url} alt={alt} className="h-full w-full object-cover" draggable={false} /> : null}
      {!url && !failed ? <div className="ff-pulse absolute inset-0 bg-ff-raise/40" /> : null}
      {failed ? <div className="absolute inset-0 flex items-center justify-center text-[10px] text-ff-err">×</div> : null}
    </div>
  );
}
