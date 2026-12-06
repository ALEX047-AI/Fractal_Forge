import { describe, expect, it } from 'vitest';
import { errorMessage } from '../api/client';
import { DEFAULT_COLOR, DEFAULT_PARAMS, paramsForFamily, sanitizeColor, sanitizeParams } from './defaults';
import { DICT, label, translate } from './i18n';
import { paletteCss, reverseStops, samplePalette } from './palettes';
import { formatZoom, panBy, planeToScreen, precisionOk, screenToPlane, zoomAt } from './view';

describe('viewport math (mirrors backend/core/viewport.py)', () => {
  const v = { center_x: -0.5, center_y: 0.25, span: 3, rotation: 0 };
  it('maps screen <-> plane both ways, imaginary axis up', () => {
    const p = screenToPlane(v, 0, 0, 400, 300);
    expect(p.x).toBeCloseTo(-2);
    expect(p.y).toBeCloseTo(0.25 + 1.125);
    const s = planeToScreen(v, p.x, p.y, 400, 300);
    expect(s.px).toBeCloseTo(0);
    expect(s.py).toBeCloseTo(0);
  });
  it('roundtrips with rotation', () => {
    const r = { ...v, rotation: 33 };
    const p = screenToPlane(r, 123, 45, 400, 300);
    const s = planeToScreen(r, p.x, p.y, 400, 300);
    expect(s.px).toBeCloseTo(123);
    expect(s.py).toBeCloseTo(45);
  });
  it('zooms around the cursor point', () => {
    const before = screenToPlane(v, 100, 80, 400, 300);
    const z = zoomAt(v, 4, 100, 80, 400, 300);
    const after = screenToPlane(z, 100, 80, 400, 300);
    expect(z.span).toBeCloseTo(0.75);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });
  it('pans opposite to the drag direction in plane units', () => {
    const p = panBy(v, 40, -20, 400);
    expect(p.center_x).toBeCloseTo(-0.5 - 0.3);
    expect(p.center_y).toBeCloseTo(0.25 - 0.15);
  });
  it('formats zoom and detects precision limits', () => {
    expect(formatZoom(3.4)).toBe('1.00×');
    expect(formatZoom(3.4e-8)).toMatch(/e\+8/);
    expect(precisionOk({ center_x: -0.7, center_y: 0, span: 1e-6 }, 1000)).toBe(true);
    expect(precisionOk({ center_x: -0.7, center_y: 0, span: 1e-14 }, 1000)).toBe(false);
  });
});

describe('defaults and sanitising', () => {
  it('fills missing and drops invalid values', () => {
    const p = sanitizeParams({ fractal: 'julia', max_iter: Number.NaN, c_re: 0.3 } as never);
    expect(p.fractal).toBe('julia');
    expect(p.max_iter).toBe(DEFAULT_PARAMS.max_iter);
    expect(p.c_re).toBe(0.3);
    expect(sanitizeColor(null)).toEqual(DEFAULT_COLOR);
  });
  it('applies catalogue defaults for a family', () => {
    const spec = {
      id: 'julia',
      kind: 'escape',
      name: ['Ж', 'J'],
      formula: '',
      smooth: true,
      view: { center_x: 0, center_y: 0, span: 3.2 },
      params: [{ key: 'c_re', label: ['a', 'a'], type: 'float', default: 0.1 }]
    } as never;
    const p = paramsForFamily(spec);
    expect(p.fractal).toBe('julia');
    expect(p.c_re).toBe(0.1);
    expect(p.span).toBe(3.2);
  });
});

describe('i18n', () => {
  it('every key has non-empty Russian and English text', () => {
    const bad = Object.entries(DICT as Record<string, unknown>).filter(
      ([, v]) => !Array.isArray(v) || v.length !== 2 || !v[0] || !v[1]
    );
    expect(bad.map(([k]) => k)).toEqual([]);
  });
  it('translates with variables and falls back to the key', () => {
    expect(translate('en', 'studio.historyInfo', { n: 3 })).toContain('3');
    expect(translate('ru', 'no.such.key')).toBe('no.such.key');
    expect(label(['да', 'yes'], 'en')).toBe('yes');
  });
});

describe('palettes (client previews)', () => {
  const stops = [
    { pos: 0, color: '#000000' },
    { pos: 1, color: '#ffffff' }
  ];
  it('samples and reverses gradients', () => {
    expect(samplePalette(stops, 0.5).map(Math.round)).toEqual([128, 128, 128]);
    expect(
      reverseStops([
        { pos: 0.2, color: '#111111' },
        { pos: 1, color: '#222222' }
      ])[0]
    ).toEqual({ pos: 0, color: '#222222' });
    expect(paletteCss(stops, '90deg', 'step')).toContain('linear-gradient');
  });
});

describe('API error messages', () => {
  it('formats FastAPI validation errors', () => {
    expect(errorMessage({ detail: 'boom' }, 422)).toBe('boom');
    expect(errorMessage({ detail: [{ loc: ['body', 'width'], msg: 'too small' }] }, 422)).toBe('width: too small');
    expect(errorMessage(null, 500)).toBe('HTTP 500');
  });
});
