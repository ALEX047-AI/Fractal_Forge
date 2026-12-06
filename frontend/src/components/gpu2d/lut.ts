/** Palette lookup tables for the GPU renderer, fetched from the server (identical to its colouring LUT). */
import type { ColorParams } from '../../api/types';

export interface Lut { key: string; size: number; rgb: Uint8Array }

const cache = new Map<string, Promise<Lut>>();

export function lutKey(c: Pick<ColorParams, 'palette' | 'stops' | 'interpolation'>): string {
  const stops = c.stops && c.stops.length >= 2 ? c.stops : null;
  return JSON.stringify({ palette: c.palette, stops, interpolation: c.interpolation });
}

export function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

export function fetchLut(c: Pick<ColorParams, 'palette' | 'stops' | 'interpolation'>): Promise<Lut> {
  const key = lutKey(c);
  let p = cache.get(key);
  if (!p) {
    p = fetch('/api/gpu/lut', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: key
    }).then(async (res) => {
      if (!res.ok) throw new Error(`LUT HTTP ${res.status}`);
      const j = (await res.json()) as { size: number; rgb: string };
      return { key, size: j.size, rgb: hexToBytes(j.rgb) };
    });
    p.catch(() => cache.delete(key));
    if (cache.size > 64) cache.delete(cache.keys().next().value as string);
    cache.set(key, p);
  }
  return p;
}
