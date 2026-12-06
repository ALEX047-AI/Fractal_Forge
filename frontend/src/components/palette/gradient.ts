/**
 * Pure gradient-editing helpers for the Palette Studio.
 *
 * Only CSS previews are computed here; fractal images are always coloured by the
 * server (backend/render/palettes.py). `sampleGradient` mirrors the server LUT
 * (linear / smoothstep / step) so a stop added on the bar gets the colour the
 * user actually sees at that position.
 */
import type { Interpolation, Stop } from '../../api/types';
import { hexToRgb, paletteCss, rgbToHex, sortStops } from '../../lib/palettes';

export const MIN_STOPS = 2;
export const MAX_STOPS = 64;
export const INTERPOLATIONS: Interpolation[] = ['linear', 'smooth', 'step'];

export const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
/** Positions are kept to 1/1000 — enough for any visible difference, stable in JSON. */
export const roundPos = (x: number): number => Math.round(clamp01(x) * 1000) / 1000;

/** Colour of the gradient at t (0..1), same rules as the server LUT. */
export function sampleGradient(
  stops: Stop[],
  t: number,
  interpolation: Interpolation = 'linear'
): [number, number, number] {
  const s = sortStops(stops);
  if (!s.length) return [0, 0, 0];
  const x = clamp01(t);
  if (s.length === 1 || x <= s[0].pos) return hexToRgb(s[0].color);
  if (x >= s[s.length - 1].pos) return hexToRgb(s[s.length - 1].color);
  // last stop with pos <= x
  let k = 0;
  for (let i = 0; i < s.length; i += 1) if (s[i].pos <= x) k = i;
  if (interpolation === 'step') return hexToRgb(s[k].color);
  const a = s[k];
  const b = s[Math.min(k + 1, s.length - 1)];
  let f = Math.min(1, Math.max(0, (x - a.pos) / Math.max(b.pos - a.pos, 1e-12)));
  if (interpolation === 'smooth') f = f * f * (3 - 2 * f);
  const ca = hexToRgb(a.color);
  const cb = hexToRgb(b.color);
  return [ca[0] + (cb[0] - ca[0]) * f, ca[1] + (cb[1] - ca[1]) * f, ca[2] + (cb[2] - ca[2]) * f];
}

/** CSS background for a gradient preview that honours the interpolation mode. */
export function gradientCss(stops: Stop[], interpolation: Interpolation = 'linear', angle = '90deg'): string {
  if (stops.length < 1) return 'transparent';
  if (interpolation !== 'smooth') return paletteCss(stops, angle, interpolation);
  // smoothstep is not a CSS easing: sample it densely
  const n = 96;
  const parts: string[] = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    parts.push(`${rgbToHex(sampleGradient(stops, t, 'smooth'))} ${(t * 100).toFixed(2)}%`);
  }
  return `linear-gradient(${angle}, ${parts.join(', ')})`;
}

/** Insert a stop at `pos` with the colour currently shown there. Returns null at the 64-stop limit. */
export function addStop(
  stops: Stop[],
  pos: number,
  interpolation: Interpolation = 'linear'
): { stops: Stop[]; index: number } | null {
  if (stops.length >= MAX_STOPS) return null;
  const p = roundPos(pos);
  const stop: Stop = { pos: p, color: rgbToHex(sampleGradient(stops, p, interpolation)) };
  const next = [...stops, stop];
  return { stops: next, index: next.length - 1 };
}

export function moveStop(stops: Stop[], index: number, pos: number): Stop[] {
  if (index < 0 || index >= stops.length) return stops;
  const p = roundPos(pos);
  if (stops[index].pos === p) return stops;
  return stops.map((s, i) => (i === index ? { ...s, pos: p } : s));
}

export function recolorStop(stops: Stop[], index: number, color: string): Stop[] {
  if (index < 0 || index >= stops.length) return stops;
  return stops.map((s, i) => (i === index ? { ...s, color: color.toLowerCase() } : s));
}

/** Remove a stop; refuses (null) when only two are left. Returns the index to select next. */
export function removeStop(stops: Stop[], index: number): { stops: Stop[]; index: number } | null {
  if (stops.length <= MIN_STOPS || index < 0 || index >= stops.length) return null;
  const next = stops.filter((_, i) => i !== index);
  return { stops: next, index: Math.min(index, next.length - 1) };
}

/** Sort stops by position and report where the stop at `index` ended up. */
export function sortWithIndex(stops: Stop[], index: number): { stops: Stop[]; index: number } {
  const tagged = stops.map((s, i) => ({ s, i }));
  tagged.sort((a, b) => a.s.pos - b.s.pos || a.i - b.i);
  return {
    stops: tagged.map((x) => x.s),
    index: Math.max(
      0,
      tagged.findIndex((x) => x.i === index)
    )
  };
}

/** Equal spacing in the current order (0 … 1). */
export function distributeEvenly(stops: Stop[]): Stop[] {
  const s = sortStops(stops);
  if (s.length < 2) return s;
  return s.map((x, i) => ({ ...x, pos: roundPos(i / (s.length - 1)) }));
}

/** Accept "#abc", "abc", "#aabbcc", "AABBCC"; return canonical "#aabbcc" or null. */
export function normalizeHex(input: string): string | null {
  const h = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(h))
    return `#${h
      .split('')
      .map((c) => c + c)
      .join('')}`.toLowerCase();
  if (/^[0-9a-fA-F]{6}$/.test(h)) return `#${h}`.toLowerCase();
  return null;
}

export function sameStops(a: Stop[] | null | undefined, b: Stop[] | null | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.length !== b.length) return false;
  const x = sortStops(a);
  const y = sortStops(b);
  return x.every((s, i) => s.pos === y[i].pos && s.color.toLowerCase() === y[i].color.toLowerCase());
}

// ------------------------------------------------------------------ JSON import / export

export interface PaletteFile {
  name?: string;
  stops: Stop[];
  interpolation?: Interpolation;
}

/** An i18n key with substitution variables (rendered by the page via t()). */
export interface ParseIssue {
  key: string;
  vars?: Record<string, string | number>;
}

export type ParseResult = { ok: true; palette: PaletteFile } | { ok: false; errors: ParseIssue[] };

/** Validate a palette JSON document of shape {name?, stops:[{pos,color}], interpolation?}. */
export function parsePaletteJson(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: [{ key: 'pstu.err.json' }] };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data))
    return { ok: false, errors: [{ key: 'pstu.err.notObject' }] };
  const obj = data as Record<string, unknown>;
  const errors: ParseIssue[] = [];

  let name: string | undefined;
  if (obj.name !== undefined) {
    if (typeof obj.name === 'string') name = obj.name.trim();
    else if (Array.isArray(obj.name) && obj.name.every((x) => typeof x === 'string') && obj.name.length > 0)
      name = obj.name[0].trim();
    else errors.push({ key: 'pstu.err.name' });
    if (name !== undefined && name.length > 80) errors.push({ key: 'pstu.err.nameLong' });
  }

  let interpolation: Interpolation | undefined;
  if (obj.interpolation !== undefined) {
    if (typeof obj.interpolation === 'string' && (INTERPOLATIONS as string[]).includes(obj.interpolation)) {
      interpolation = obj.interpolation as Interpolation;
    } else {
      errors.push({ key: 'pstu.err.interp', vars: { value: JSON.stringify(obj.interpolation) } });
    }
  }

  const stops: Stop[] = [];
  if (!Array.isArray(obj.stops)) {
    errors.push({ key: 'pstu.err.noStops' });
  } else {
    if (obj.stops.length < MIN_STOPS) errors.push({ key: 'pstu.err.tooFew' });
    if (obj.stops.length > MAX_STOPS) errors.push({ key: 'pstu.err.tooMany', vars: { max: MAX_STOPS } });
    obj.stops.slice(0, MAX_STOPS + 1).forEach((raw, i) => {
      const n = i + 1;
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        errors.push({ key: 'pstu.err.stopShape', vars: { n } });
        return;
      }
      const s = raw as Record<string, unknown>;
      const pos = s.pos;
      const color = s.color;
      let ok = true;
      if (typeof pos !== 'number' || !Number.isFinite(pos) || pos < 0 || pos > 1) {
        errors.push({ key: 'pstu.err.pos', vars: { n, value: String(pos) } });
        ok = false;
      }
      if (typeof color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(color)) {
        errors.push({ key: 'pstu.err.color', vars: { n, value: String(color) } });
        ok = false;
      }
      if (ok) stops.push({ pos: roundPos(pos as number), color: (color as string).toLowerCase() });
    });
  }
  if (errors.length) return { ok: false, errors: errors.slice(0, 8) };
  return { ok: true, palette: { name, stops: sortStops(stops), interpolation } };
}

export function paletteToJson(name: string, stops: Stop[], interpolation: Interpolation): string {
  return JSON.stringify(
    {
      app: 'FractalForge',
      kind: 'palette',
      version: 1,
      name,
      interpolation,
      stops: sortStops(stops).map((s) => ({ pos: s.pos, color: s.color }))
    },
    null,
    2
  );
}

/** File-name-safe slug (keeps Cyrillic letters). */
export function slugify(name: string): string {
  const s = name
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return s.slice(0, 48) || 'palette';
}
