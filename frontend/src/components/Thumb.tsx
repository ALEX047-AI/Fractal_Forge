/** Small server-rendered preview image with a module-level cache. */
import { useEffect, useState } from 'react';
import { isAbort, renderImage } from '../api/client';
import type { ColorParams, FractalParams } from '../api/types';
import { DEFAULT_COLOR, sanitizeColor, sanitizeParams } from '../lib/defaults';
import { renderRequest } from '../lib/store';
import { cn } from '../lib/cn';

// Object URLs of rendered thumbnails, oldest first. Bounded so that browsing a large gallery
// does not keep every image blob alive for the lifetime of the page.
const cache = new Map<string, string>();
const CACHE_LIMIT = 240;
const queue: (() => Promise<void>)[] = [];
let running = 0;
const MAX_PARALLEL = 2;

function remember(key: string, url: string) {
  cache.set(key, url);
  while (cache.size > CACHE_LIMIT) {
    const [oldKey, oldUrl] = cache.entries().next().value as [string, string];
    cache.delete(oldKey);
    URL.revokeObjectURL(oldUrl);
  }
}

function schedule(task: () => Promise<void>) {
  queue.push(task);
  const pump = () => {
    while (running < MAX_PARALLEL) {
      const next = queue.shift();
      if (!next) return;
      running += 1;
      void next().finally(() => {
        running -= 1;
        pump();
      });
    }
  };
  pump();
}

export default function Thumb({
  params,
  color,
  width = 240,
  height = 160,
  className,
  alt = ''
}: {
  params: Partial<FractalParams>;
  color?: Partial<ColorParams>;
  width?: number;
  height?: number;
  className?: string;
  alt?: string;
}) {
  const req = renderRequest(sanitizeParams(params), sanitizeColor(color || DEFAULT_COLOR), width, height, 1);
  const key = JSON.stringify(req);
  const [url, setUrl] = useState<string | null>(cache.get(key) ?? null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const cached = cache.get(key);
    if (cached) {
      setUrl(cached);
      return undefined;
    }
    const ctrl = new AbortController();
    schedule(async () => {
      if (ctrl.signal.aborted) return;
      try {
        const res = await renderImage(req, ctrl.signal);
        remember(key, res.url);
        setUrl(res.url);
      } catch (e) {
        if (!isAbort(e)) setFailed(true);
      }
    });
    // Aborting rejects the pending request, so no state is set after unmount.
    return () => ctrl.abort();
    // `req` is fully described by `key`; depending on the object would refetch on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <div className={cn('relative overflow-hidden bg-black', className)} style={{ aspectRatio: `${width} / ${height}` }}>
      {url ? <img src={url} alt={alt} className="h-full w-full object-cover" draggable={false} /> : null}
      {!url && !failed ? <div className="ff-pulse absolute inset-0 bg-ff-raise/40" /> : null}
      {failed ? (
        <div className="absolute inset-0 flex items-center justify-center text-[10px] text-ff-err">×</div>
      ) : null}
    </div>
  );
}
