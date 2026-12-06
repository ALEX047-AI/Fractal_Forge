/**
 * Cache of preview frames rendered by POST /api/animation/frame.
 *
 * Frames are keyed by their exact (quantised) time, so the viewer can only
 * ever display an image for the time it was rendered at. Requests run with
 * bounded concurrency; "urgent" requests (scrubbing) jump the queue. The
 * whole cache is invalidated when the keyframes or the resolution change.
 */
import { errorText, isAbort } from '../../api/client';
export type FrameFetcher = (time: number, signal: AbortSignal) => Promise<Blob>;

export const timeKey = (t: number) => (Math.round(t * 1e6) / 1e6).toFixed(6);

interface Pending {
  time: number;
  resolve: (url: string) => void;
  reject: (e: unknown) => void;
}

export class FrameCache {
  private urls = new Map<string, string>();
  private inflight = new Map<string, Promise<string>>();
  private queue: Pending[] = [];
  private running = 0;
  private ctrl = new AbortController();
  private disposed = false;
  readonly errors = new Map<string, string>();

  constructor(
    private fetcher: FrameFetcher,
    private onChange: () => void,
    private maxEntries = 400,
    private concurrency = 3,
    private makeUrl: (b: Blob) => string = (b) => URL.createObjectURL(b),
    private revokeUrl: (u: string) => void = (u) => URL.revokeObjectURL(u)
  ) {}

  get size(): number {
    return this.urls.size;
  }

  get pending(): number {
    return this.running + this.queue.length;
  }

  get(time: number): string | undefined {
    const k = timeKey(time);
    const u = this.urls.get(k);
    if (u) {
      // LRU touch
      this.urls.delete(k);
      this.urls.set(k, u);
    }
    return u;
  }

  has(time: number): boolean {
    return this.urls.has(timeKey(time));
  }

  isLoading(time: number): boolean {
    return this.inflight.has(timeKey(time));
  }

  request(time: number, urgent = false): Promise<string> {
    const k = timeKey(time);
    const cached = this.urls.get(k);
    if (cached) return Promise.resolve(cached);
    const existing = this.inflight.get(k);
    if (existing) {
      if (urgent) {
        const i = this.queue.findIndex((q) => timeKey(q.time) === k);
        if (i > 0) this.queue.unshift(...this.queue.splice(i, 1));
      }
      return existing;
    }
    this.errors.delete(k);
    const p = new Promise<string>((resolve, reject) => {
      const item = { time, resolve, reject };
      if (urgent) this.queue.unshift(item);
      else this.queue.push(item);
    });
    this.inflight.set(k, p);
    p.catch(() => undefined);
    this.pump();
    return p;
  }

  /** Drop queued (not yet started) requests, e.g. when scrubbing away from them. */
  dropQueued(keep?: (time: number) => boolean): void {
    const kept: Pending[] = [];
    for (const q of this.queue) {
      if (keep?.(q.time)) kept.push(q);
      else {
        this.inflight.delete(timeKey(q.time));
        q.reject(new DOMException('dropped', 'AbortError'));
      }
    }
    this.queue = kept;
  }

  private pump(): void {
    while (!this.disposed && this.running < this.concurrency) {
      const item = this.queue.shift();
      if (!item) return;
      const k = timeKey(item.time);
      this.running += 1;
      this.fetcher(item.time, this.ctrl.signal)
        .then((blob) => {
          if (this.disposed) throw new DOMException('disposed', 'AbortError');
          const url = this.makeUrl(blob);
          this.urls.set(k, url);
          this.evict();
          item.resolve(url);
        })
        .catch((e: unknown) => {
          if (!this.disposed && !isAbort(e)) this.errors.set(k, errorText(e));
          item.reject(e);
        })
        .finally(() => {
          this.inflight.delete(k);
          this.running -= 1;
          if (!this.disposed) {
            this.onChange();
            this.pump();
          }
        });
    }
  }

  private evict(): void {
    while (this.urls.size > this.maxEntries) {
      const [k, u] = this.urls.entries().next().value as [string, string];
      this.urls.delete(k);
      this.revokeUrl(u);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.ctrl.abort();
    for (const q of this.queue) q.reject(new DOMException('disposed', 'AbortError'));
    this.queue = [];
    for (const u of this.urls.values()) this.revokeUrl(u);
    this.urls.clear();
    this.inflight.clear();
  }
}
