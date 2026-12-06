/** Client-side palette helpers (CSS previews only — images are coloured by the server). */
import type { Stop } from '../api/types';

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map((c) => c + c)
          .join('')
      : h;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;
}

export const sortStops = (stops: Stop[]): Stop[] => [...stops].sort((a, b) => a.pos - b.pos);

export function samplePalette(stops: Stop[], t: number): [number, number, number] {
  const s = sortStops(stops);
  if (!s.length) return [0, 0, 0];
  const x = Math.min(1, Math.max(0, t));
  if (x <= s[0].pos) return hexToRgb(s[0].color);
  for (let i = 0; i < s.length - 1; i += 1) {
    const a = s[i];
    const b = s[i + 1];
    if (x >= a.pos && x <= b.pos) {
      const k = (x - a.pos) / (b.pos - a.pos || 1);
      const ca = hexToRgb(a.color);
      const cb = hexToRgb(b.color);
      return [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k];
    }
  }
  return hexToRgb(s[s.length - 1].color);
}

export function paletteCss(
  stops: Stop[],
  angle = '90deg',
  interpolation: 'linear' | 'smooth' | 'step' = 'linear'
): string {
  const s = sortStops(stops);
  if (interpolation === 'step') {
    const parts: string[] = [];
    s.forEach((x, i) => {
      const end = i < s.length - 1 ? s[i + 1].pos : 1;
      parts.push(`${x.color} ${(x.pos * 100).toFixed(1)}%`, `${x.color} ${(end * 100).toFixed(1)}%`);
    });
    return `linear-gradient(${angle}, ${parts.join(', ')})`;
  }
  return `linear-gradient(${angle}, ${s.map((x) => `${x.color} ${(x.pos * 100).toFixed(1)}%`).join(', ')})`;
}

export function reverseStops(stops: Stop[]): Stop[] {
  return sortStops(stops)
    .map((s) => ({ ...s, pos: +(1 - s.pos).toFixed(4) }))
    .sort((a, b) => a.pos - b.pos);
}
