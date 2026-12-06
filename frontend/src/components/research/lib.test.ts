import type { BoxRow, MeasureResult } from '../../api/types';
import {
  addResolution,
  compareJob,
  compareMeasure,
  defaultBoxSizes,
  effectiveFitRange,
  extent,
  fmt,
  fmtSigned,
  fmtTick,
  interceptThroughMean,
  jobCsvRows,
  linearScale,
  linspace,
  measureCsvRows,
  niceTicks,
  parseRoi,
  scalesInRange,
  slug,
  stripImages,
  type ResolutionResult,
  type SensitivityResult
} from './lib';
import { translateWarning, warningKey } from './warnings';

const row = (s: number, n: number, fit = true): BoxRow => ({
  box_size: s,
  count: n,
  log_inv_size: Math.log(1 / s),
  log_count: Math.log(n),
  used_in_fit: fit,
  local_slope: null
});

describe('linspace', () => {
  it('includes both ends', () => {
    expect(linspace(0, 1, 5)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });
  it('clamps the number of steps to 2..40', () => {
    expect(linspace(0, 1, 1)).toHaveLength(2);
    expect(linspace(0, 1, 100)).toHaveLength(40);
  });
  it('rounds and de-duplicates integer parameters', () => {
    expect(linspace(1, 3, 5, true)).toEqual([1, 2, 3]);
  });
  it('avoids floating-point noise', () => {
    expect(linspace(0.1, 0.3, 3)).toEqual([0.1, 0.2, 0.3]);
  });
  it('rejects non-finite input', () => {
    expect(linspace(Number.NaN, 1, 3)).toEqual([]);
  });
});

describe('box sizes and fit range (mirror of backend defaults)', () => {
  it('uses powers of two up to n/4', () => {
    expect(defaultBoxSizes(256)).toEqual([1, 2, 4, 8, 16, 32, 64]);
  });
  it('auto range is 2 … n/8', () => {
    expect(effectiveFitRange(1024, null, null)).toEqual([2, 128]);
    expect(scalesInRange(1024, null, null)).toBe(7);
  });
  it('falls back to all scales when the auto range is too narrow', () => {
    expect(effectiveFitRange(64, null, null)).toEqual([2, 8]);
    expect(effectiveFitRange(32, null, null)).toEqual([1, 8]);
  });
  it('a single bound defaults the other to the extreme scale', () => {
    expect(effectiveFitRange(1024, 4, null)).toEqual([4, 256]);
    expect(scalesInRange(1024, 64, 128)).toBe(2);
  });
});

describe('addResolution / parseRoi', () => {
  it('keeps a sorted unique list within limits', () => {
    expect(addResolution([128, 512], 256)).toEqual([128, 256, 512]);
    expect(addResolution([128], 128)).toBeNull();
    expect(addResolution([128], 32)).toBeNull();
    expect(
      addResolution(
        Array.from({ length: 12 }, (_, i) => 64 + i),
        4096
      )
    ).toBeNull();
  });
  it('parses ROI strings', () => {
    expect(parseRoi('')).toBeNull();
    expect(parseRoi(' 0, 0, 10 ,20 ')).toEqual([0, 0, 10, 20]);
    expect(parseRoi('10,0,5,20')).toBe('invalid');
    expect(parseRoi('1,2,3')).toBe('invalid');
    expect(parseRoi('a,b,c,d')).toBe('invalid');
  });
});

describe('chart scales', () => {
  it('maps domain to range linearly', () => {
    const s = linearScale(0, 10, 100, 200);
    expect(s(0)).toBe(100);
    expect(s(5)).toBe(150);
    expect(s(10)).toBe(200);
  });
  it('builds nice ticks', () => {
    expect(niceTicks(0, 1, 5).ticks).toEqual([0, 0.2, 0.4, 0.6, 0.8, 1]);
    expect(niceTicks(1.03, 1.97, 4).ticks).toEqual([1.2, 1.4, 1.6, 1.8]);
  });
  it('pads extents and handles degenerate input', () => {
    expect(extent([0, 10], 0.1)).toEqual([-1, 11]);
    const [lo, hi] = extent([2, 2]);
    expect(lo).toBeLessThan(2);
    expect(hi).toBeGreaterThan(2);
    expect(extent([])).toEqual([0, 1]);
  });
  it('formats ticks by step', () => {
    expect(fmtTick(0.4, 0.2)).toBe('0.4');
    expect(fmtTick(-0.0001, 0.5)).toBe('0.0');
    expect(fmtTick(3, 1)).toBe('3');
  });
});

describe('formatting', () => {
  it('shows a dash for missing values', () => {
    expect(fmt(null)).toBe('—');
    expect(fmt(Number.NaN)).toBe('—');
    expect(fmt(1.23456, 2)).toBe('1.23');
    expect(fmtSigned(-0.5, 1)).toBe('−0.5');
  });
  it('makes ASCII file names', () => {
    expect(slug('Множество / Julia set!')).toMatch(/^[\w.-]+$/);
    expect(slug('')).toBe('fractalforge');
  });
});

describe('intercept for drawing the backend line', () => {
  it('equals the OLS intercept for exact power laws', () => {
    const rows = [row(1, 1000), row(2, 250), row(4, 62.5)];
    // N = 1000 · s^-2 → log N = 2·log(1/s) + log 1000
    expect(interceptThroughMean(rows, 2)).toBeCloseTo(Math.log(1000), 10);
  });
  it('ignores rows outside the fit', () => {
    expect(interceptThroughMean([row(1, 10, false), row(2, 5)], 1)).toBeUndefined();
  });
});

describe('CSV rows', () => {
  it('flattens box rows', () => {
    const r = { rows: [row(2, 100), row(4, 30, false)] } as MeasureResult;
    expect(measureCsvRows(r)).toEqual([
      expect.objectContaining({ box_size: 2, count: 100, used_in_fit: 1 }),
      expect.objectContaining({ box_size: 4, count: 30, used_in_fit: 0 })
    ]);
  });
  it('names the swept parameter column', () => {
    const r: SensitivityResult = {
      kind: 'sensitivity',
      parameter: 'max_iter',
      target: 'boundary',
      summary: null,
      config: {},
      rows: [
        { value: 100, dimension: 1.2, r_squared: 0.99, ci_low: 1.1, ci_high: 1.3, fill_fraction: 0.1, error: null }
      ]
    };
    expect(jobCsvRows(r)[0]).toMatchObject({ max_iter: 100, dimension: 1.2 });
  });
});

describe('reproducibility', () => {
  const a = { dimension: 1.5, rows: [row(2, 100), row(4, 30)], config_hash: 'abc' };
  it('detects identical results', () => {
    expect(compareMeasure(a, { ...a, rows: a.rows.map((r) => ({ ...r })) }).identical).toBe(true);
  });
  it('detects different counts or hashes', () => {
    expect(compareMeasure(a, { ...a, rows: [row(2, 101), row(4, 30)] }).sameRows).toBe(false);
    const r = compareMeasure(a, { ...a, dimension: 1.6, config_hash: 'x' });
    expect(r.identical).toBe(false);
    expect(r.deltaDimension).toBeCloseTo(0.1);
  });
  it('compares study series', () => {
    const s: ResolutionResult = {
      kind: 'resolution',
      target: 'set',
      reference: null,
      config: {},
      rows: [{ resolution: 128, dimension: 1.5, r_squared: 1, ci_low: 1, ci_high: 2, scales: 4 }]
    };
    expect(compareJob(s, s).identical).toBe(true);
    expect(compareJob(s, { ...s, rows: [{ ...s.rows[0], dimension: 1.4 }] }).identical).toBe(false);
  });
  it('strips images before storing', () => {
    expect(stripImages({ a: 1, mask_png: 'x', rows: [{ mask_png: 'y', b: 2 }], thumbnail: 'z' })).toEqual({
      a: 1,
      rows: [{ b: 2 }]
    });
  });
});

describe('backend warnings', () => {
  const t = (k: string, v?: Record<string, string | number>) =>
    `${k}${v && Object.keys(v).length ? JSON.stringify(v) : ''}`;
  it('maps known messages to i18n keys', () => {
    expect(warningKey('R² = 0.9812 < 0.99: зависимость')).toEqual({
      key: 'research.warn.lowR2',
      vars: { r2: '0.9812' }
    });
    expect(translateWarning('Мало масштабов в регрессии (< 5)', t)).toBe('research.warn.fewScales');
  });
  it('keeps unknown messages verbatim', () => {
    expect(translateWarning('something new', t)).toBe('something new');
  });
});
