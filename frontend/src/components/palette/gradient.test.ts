import { describe, expect, it } from 'vitest';
import type { Stop } from '../../api/types';
import {
  MAX_STOPS,
  addStop,
  distributeEvenly,
  gradientCss,
  moveStop,
  normalizeHex,
  paletteToJson,
  parsePaletteJson,
  removeStop,
  roundPos,
  sameStops,
  sampleGradient,
  slugify,
  sortWithIndex
} from './gradient';

const BW: Stop[] = [
  { pos: 0, color: '#000000' },
  { pos: 1, color: '#ffffff' }
];

describe('sampleGradient', () => {
  it('interpolates linearly, smoothly and in steps like the server LUT', () => {
    expect(sampleGradient(BW, 0.5, 'linear').map(Math.round)).toEqual([128, 128, 128]);
    expect(sampleGradient(BW, 0.25, 'smooth')[0]).toBeCloseTo(255 * 0.15625, 3);
    expect(sampleGradient(BW, 0.99, 'step')).toEqual([0, 0, 0]);
    expect(sampleGradient(BW, 1, 'step')).toEqual([255, 255, 255]);
  });
  it('clamps outside the stop range', () => {
    const s: Stop[] = [
      { pos: 0.2, color: '#ff0000' },
      { pos: 0.8, color: '#0000ff' }
    ];
    expect(sampleGradient(s, 0)).toEqual([255, 0, 0]);
    expect(sampleGradient(s, 1)).toEqual([0, 0, 255]);
    expect(sampleGradient(s, -5)).toEqual([255, 0, 0]);
  });
});

describe('stop editing', () => {
  it('adds a stop with the sampled colour and refuses beyond the limit', () => {
    const r = addStop(BW, 0.5);
    expect(r?.stops).toHaveLength(3);
    expect(r?.stops[r.index]).toEqual({ pos: 0.5, color: '#808080' });
    const full = Array.from({ length: MAX_STOPS }, (_, i) => ({ pos: i / (MAX_STOPS - 1), color: '#000000' }));
    expect(addStop(full, 0.5)).toBeNull();
  });
  it('keeps positions within 0..1', () => {
    expect(moveStop(BW, 0, -3)[0].pos).toBe(0);
    expect(moveStop(BW, 0, 7)[0].pos).toBe(1);
    expect(moveStop(BW, 0, 0.12345)[0].pos).toBe(0.123);
    expect(roundPos(Number.NaN)).toBe(0);
  });
  it('never drops below two stops', () => {
    expect(removeStop(BW, 0)).toBeNull();
    const three = [...BW, { pos: 0.5, color: '#ff0000' }];
    expect(removeStop(three, 2)).toEqual({ stops: BW, index: 1 });
  });
  it('sorts and tracks the selected stop', () => {
    const s: Stop[] = [
      { pos: 0.9, color: '#111111' },
      { pos: 0.1, color: '#222222' },
      { pos: 0.5, color: '#333333' }
    ];
    const r = sortWithIndex(s, 0);
    expect(r.stops.map((x) => x.pos)).toEqual([0.1, 0.5, 0.9]);
    expect(r.index).toBe(2);
  });
  it('distributes evenly', () => {
    const s: Stop[] = [
      { pos: 0.9, color: '#111111' },
      { pos: 0.1, color: '#222222' },
      { pos: 0.2, color: '#333333' }
    ];
    expect(distributeEvenly(s).map((x) => x.pos)).toEqual([0, 0.5, 1]);
    expect(distributeEvenly(s).map((x) => x.color)).toEqual(['#222222', '#333333', '#111111']);
  });
  it('compares stop sets regardless of order and case', () => {
    expect(
      sameStops(BW, [
        { pos: 1, color: '#FFFFFF' },
        { pos: 0, color: '#000000' }
      ])
    ).toBe(true);
    expect(
      sameStops(BW, [
        { pos: 1, color: '#fffffe' },
        { pos: 0, color: '#000000' }
      ])
    ).toBe(false);
  });
});

describe('normalizeHex', () => {
  it('accepts short and long forms', () => {
    expect(normalizeHex('#ABC')).toBe('#aabbcc');
    expect(normalizeHex('a1b2c3')).toBe('#a1b2c3');
    expect(normalizeHex('#12345')).toBeNull();
    expect(normalizeHex('red')).toBeNull();
  });
});

describe('gradientCss', () => {
  it('uses hard edges for step and dense samples for smooth', () => {
    expect(gradientCss(BW, 'step')).toContain('#000000 100.0%');
    expect(gradientCss(BW, 'smooth').split('%').length).toBeGreaterThan(90);
  });
});

describe('palette JSON', () => {
  it('round-trips export → import', () => {
    const s: Stop[] = [
      { pos: 1, color: '#ffffff' },
      { pos: 0, color: '#102030' }
    ];
    const r = parsePaletteJson(paletteToJson('Ночь', s, 'smooth'));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.palette.name).toBe('Ночь');
      expect(r.palette.interpolation).toBe('smooth');
      expect(r.palette.stops).toEqual([
        { pos: 0, color: '#102030' },
        { pos: 1, color: '#ffffff' }
      ]);
    }
  });
  it('accepts [ru, en] names and a missing interpolation', () => {
    const r = parsePaletteJson(JSON.stringify({ name: ['Огонь', 'Fire'], stops: BW }));
    expect(r.ok && r.palette.name).toBe('Огонь');
    expect(r.ok && r.palette.interpolation).toBeUndefined();
  });
  it('reports precise errors', () => {
    const keys = (txt: string) => {
      const r = parsePaletteJson(txt);
      return r.ok ? [] : r.errors.map((e) => e.key);
    };
    expect(keys('{oops')).toEqual(['pstu.err.json']);
    expect(keys('[1,2]')).toEqual(['pstu.err.notObject']);
    expect(keys('{}')).toEqual(['pstu.err.noStops']);
    expect(keys(JSON.stringify({ stops: [{ pos: 0, color: '#000000' }] }))).toEqual(['pstu.err.tooFew']);
    expect(keys(JSON.stringify({ stops: [{ pos: 2, color: '#000000' }, { pos: 0.5, color: 'red' }, 5] }))).toEqual([
      'pstu.err.pos',
      'pstu.err.color',
      'pstu.err.stopShape'
    ]);
    expect(keys(JSON.stringify({ stops: BW, interpolation: 'cubic' }))).toEqual(['pstu.err.interp']);
    const many = Array.from({ length: MAX_STOPS + 1 }, (_, i) => ({ pos: i / MAX_STOPS, color: '#000000' }));
    expect(keys(JSON.stringify({ stops: many }))).toEqual(['pstu.err.tooMany']);
  });
});

describe('slugify', () => {
  it('keeps letters and digits', () => {
    expect(slugify('  Моя палитра #2 ')).toBe('моя-палитра-2');
    expect(slugify('***')).toBe('palette');
  });
});
