/** Palette lookup tables for the GPU renderer, fetched from the server (identical to its colouring LUT). */
import { apiFetch } from '../../api/client';
import type { ColorParams } from '../../api/types';

export interface Lut {
  key: string;
  size: number;
  rgb: Uint8Array;
}

const cache = new Map<string, Promise<Lut>>();

export function lutKey(c: Pick<ColorParams, 'palette' | 'stops' | 'interpolation'>): string {
  const stops = c.stops && c.stops.length >= 2 ? c.stops : null;
  return JSON.stringify({ palette: c.palette, stops, interpolation: c.interpolation });
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function fetchLut(c: Pick<ColorParams, 'palette' | 'stops' | 'interpolation'>): Promise<Lut> {
  const key = lutKey(c);
  let p = cache.get(key);
  if (!p) {
    p = apiFetch('/api/gpu/lut', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: key
    }).then(async (res) => {
      const j = (await res.json()) as { size: number; rgb: string };
      return { key, size: j.size, rgb: hexToBytes(j.rgb) };
    });
    // a failed request must not stay cached
    p.catch(() => cache.delete(key));
    const oldest = cache.keys().next();
    if (cache.size > 64 && !oldest.done) cache.delete(oldest.value);
    cache.set(key, p);
  }
  return p;
}
