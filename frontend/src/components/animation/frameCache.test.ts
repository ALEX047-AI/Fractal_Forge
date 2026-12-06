import { FrameCache, timeKey } from './frameCache';

function setup(concurrency = 2, maxEntries = 400) {
  const calls: number[] = [];
  const resolvers = new Map<string, () => void>();
  const revoked: string[] = [];
  const fetcher = (time: number, signal: AbortSignal) =>
    new Promise<Blob>((resolve, reject) => {
      calls.push(time);
      resolvers.set(timeKey(time), () => resolve(new Blob([String(time)])));
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
  let changes = 0;
  const cache = new FrameCache(
    fetcher,
    () => {
      changes += 1;
    },
    maxEntries,
    concurrency,
    (b) => `blob:${b.size}:${Math.random()}`,
    (u) => revoked.push(u)
  );
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { cache, calls, resolvers, revoked, flush, changes: () => changes };
}

describe('FrameCache', () => {
  it('keys frames by exact time and never returns another time', async () => {
    const { cache, resolvers, flush } = setup();
    const p = cache.request(1 / 3);
    resolvers.get(timeKey(1 / 3))!();
    await p;
    expect(cache.has(1 / 3)).toBe(true);
    expect(cache.has(0.333)).toBe(false);
    expect(cache.get(0.5)).toBeUndefined();
    await flush();
  });

  it('dedupes concurrent requests and limits concurrency', () => {
    const { cache, calls } = setup(2);
    void cache.request(0).catch(() => undefined);
    void cache.request(0).catch(() => undefined);
    void cache.request(1).catch(() => undefined);
    void cache.request(2).catch(() => undefined);
    expect(calls).toEqual([0, 1]);
    expect(cache.pending).toBe(3);
  });

  it('urgent requests jump the queue', async () => {
    const { cache, calls, resolvers, flush } = setup(1);
    void cache.request(0).catch(() => undefined);
    void cache.request(1).catch(() => undefined);
    void cache.request(2).catch(() => undefined);
    void cache.request(3, true).catch(() => undefined);
    resolvers.get(timeKey(0))!();
    await flush();
    expect(calls).toEqual([0, 3]);
  });

  it('drops queued requests on demand', async () => {
    const { cache, calls, resolvers, flush } = setup(1);
    void cache.request(0).catch(() => undefined);
    const dropped = cache.request(1);
    void cache.request(2).catch(() => undefined);
    cache.dropQueued((t) => t === 2);
    await expect(dropped).rejects.toMatchObject({ name: 'AbortError' });
    resolvers.get(timeKey(0))!();
    await flush();
    expect(calls).toEqual([0, 2]);
  });

  it('evicts least recently used frames and revokes their URLs', async () => {
    const { cache, resolvers, revoked, flush } = setup(4, 2);
    for (const t of [0, 1, 2]) {
      const p = cache.request(t);
      resolvers.get(timeKey(t))!();
      await p;
      if (t === 1) cache.get(0); // touch 0 → 1 becomes the oldest
    }
    await flush();
    expect(cache.size).toBe(2);
    expect(cache.has(1)).toBe(false);
    expect(cache.has(0)).toBe(true);
    expect(revoked).toHaveLength(1);
  });

  it('dispose aborts in-flight work and frees URLs', async () => {
    const { cache, resolvers, revoked } = setup(1);
    const a = cache.request(0);
    resolvers.get(timeKey(0))!();
    await a;
    const b = cache.request(1);
    cache.dispose();
    await expect(b).rejects.toMatchObject({ name: 'AbortError' });
    expect(revoked).toHaveLength(1);
    expect(cache.size).toBe(0);
  });
});
