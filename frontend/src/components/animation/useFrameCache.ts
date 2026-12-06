import { useEffect, useMemo, useRef, useState } from 'react';
import { postForBlob } from '../../api/client';
import type { Keyframe } from '../../api/types';
import { FrameCache } from './frameCache';

/**
 * A FrameCache bound to (keyframes, resolution); a new cache is created (and
 * the old one disposed, aborting its requests) whenever they change.
 */
export function useFrameCache(keyframes: Keyframe[], width: number, height: number, concurrency = 3) {
  const [version, setVersion] = useState(0);
  const [cache, setCache] = useState<FrameCache | null>(null);
  const sig = useMemo(() => JSON.stringify({ keyframes, width, height }), [keyframes, width, height]);
  const bodyRef = useRef({ keyframes, width, height });
  bodyRef.current = { keyframes, width, height };

  useEffect(() => {
    const body = bodyRef.current;
    if (!body.keyframes.length) {
      setCache(null);
      return undefined;
    }
    const c = new FrameCache(
      (time, signal) => postForBlob('/api/animation/frame', { ...body, time }, signal),
      () => setVersion((v) => v + 1),
      400,
      concurrency
    );
    setCache(c);
    return () => c.dispose();
  }, [sig, concurrency]);

  return { cache, version };
}
