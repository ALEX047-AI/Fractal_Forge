import type { BoxRow } from '../../api/types';
import {
  acceptFiles,
  batchFormFields,
  compareSeries,
  describeParams,
  isBatchResult,
  okRows,
  paramsError,
  toggleSelection,
  warningCounts,
  type BatchParams,
  type BatchRow,
  type CompareStudy
} from './batchLib';
import { translateWarning, warningKey } from './warnings';

const P: BatchParams = {
  threshold_mode: 'otsu',
  threshold: null,
  invert: false,
  target: 'set',
  fit_min: null,
  fit_max: null,
  offsets: 1
};
const f = (name: string, size = 1000, type = 'image/png') => ({ name, size, type });
const box = (s: number, used = true): BoxRow => ({
  box_size: s,
  count: 10,
  log_inv_size: -Math.log(s),
  log_count: 1,
  used_in_fit: used,
  local_slope: null
});

describe('acceptFiles', () => {
  it('accepts images and rejects wrong type, empty, oversized, duplicates and overflow', () => {
    const existing = [f('a.png', 10)];
    const { accepted, rejected } = acceptFiles(
      existing,
      [
        f('b.jpg', 10, 'image/jpeg'),
        f('c.txt', 10, 'text/plain'),
        f('d.png', 0),
        f('e.png', 20, 'image/png'),
        f('a.png', 10),
        f('g.tif', 5, ''),
        f('h.bin', 5, '')
      ],
      4,
      15
    );
    expect(accepted.map((x) => x.name)).toEqual(['b.jpg', 'g.tif']);
    expect(rejected).toEqual([
      { name: 'c.txt', reason: 'type' },
      { name: 'd.png', reason: 'empty' },
      { name: 'e.png', reason: 'size' },
      { name: 'a.png', reason: 'duplicate' },
      { name: 'h.bin', reason: 'type' }
    ]);
    const full = acceptFiles([f('1.png'), f('2.png')], [f('3.png'), f('4.png')], 3);
    expect(full.accepted.length).toBe(1);
    expect(full.rejected).toEqual([{ name: '4.png', reason: 'count' }]);
  });
});

describe('batch form and parameter checks', () => {
  it('builds form fields', () => {
    expect(batchFormFields(P)).toEqual([
      ['threshold_mode', 'otsu'],
      ['invert', 'false'],
      ['target', 'set'],
      ['offsets', '1']
    ]);
    const fixed = batchFormFields({
      ...P,
      threshold_mode: 'fixed',
      threshold: 0.4,
      invert: true,
      target: 'boundary',
      fit_min: 2,
      fit_max: 64
    });
    expect(Object.fromEntries(fixed)).toEqual({
      threshold_mode: 'fixed',
      threshold: '0.4',
      invert: 'true',
      target: 'boundary',
      offsets: '1',
      fit_min: '2',
      fit_max: '64'
    });
  });
  it('validates parameters', () => {
    expect(paramsError(P)).toBeNull();
    expect(paramsError({ ...P, threshold_mode: 'fixed', threshold: 1 })).toBe('research.batch.err.threshold');
    expect(paramsError({ ...P, threshold_mode: 'fixed', threshold: 0.5 })).toBeNull();
    expect(paramsError({ ...P, fit_min: 64, fit_max: 8 })).toBe('research.fit.order');
  });
  it('describes parameters', () => {
    const L = { otsu: 'Otsu', fixed: 'thr', inv: 'inv', set: 'set', boundary: 'bnd', auto: 'auto' };
    expect(describeParams(P, L)).toBe('Otsu · set · auto');
    expect(
      describeParams({ ...P, threshold_mode: 'fixed', threshold: 0.3, invert: true, target: 'boundary', fit_min: 4 }, L)
    ).toBe('thr 0.3 · inv · bnd · 4–… px');
  });
});

describe('selection and rows', () => {
  it('toggles with a limit', () => {
    expect(toggleSelection([], 'a')).toEqual(['a']);
    expect(toggleSelection(['a', 'b'], 'a')).toEqual(['b']);
    expect(toggleSelection(['a', 'b'], 'c', 2)).toEqual(['b', 'c']);
  });
  it('keeps successful rows and counts warnings', () => {
    const rows: BatchRow[] = [
      { index: 0, label: 'a', error: null, dimension: 1.5, rows: [box(2)], warnings: ['w1', 'w2', 'w1'] },
      { index: 1, label: 'b', error: 'bad', dimension: null, warnings: [] },
      { index: 2, label: 'c', error: null, dimension: 1.6, rows: [box(2)], warnings: ['w1'] }
    ];
    expect(okRows(rows).map((r) => r.label)).toEqual(['a', 'c']);
    expect(warningCounts(rows)).toEqual([
      { text: 'w1', count: 2 },
      { text: 'w2', count: 1 }
    ]);
    expect(isBatchResult({ kind: 'batch', rows, batch_id: 'rb-1' })).toBe(true);
    expect(isBatchResult({ kind: 'compare', rows })).toBe(false);
  });
});

describe('compareSeries', () => {
  const study = (id: string, pooled: boolean): CompareStudy => ({
    id,
    name: id.toUpperCase(),
    created: 0,
    params: P,
    aggregate: null,
    mean_ci_width: null,
    mean_r_squared: null,
    warnings: [],
    delta_vs_first: null,
    welch_p_vs_first: null,
    images: [
      { index: 0, label: 'x', dimension: 1.2, ci95: [1, 1.4], r_squared: 1, intercept: 0, rows: [box(2), box(4)] },
      { index: 1, label: 'y', dimension: 1.3, ci95: [1, 1.4], r_squared: 1, intercept: 0, rows: [box(2)] }
    ],
    pooled: pooled ? { rows: [box(2), box(4)], dimension: 1.25, intercept: 0.1 } : null
  });
  it('builds pooled and per-image series with study colours', () => {
    const s = [study('a', true), study('b', false)];
    const pooled = compareSeries(s, 'pooled', ['red', 'blue']);
    expect(pooled.map((x) => [x.label, x.color, x.dimension])).toEqual([['1. A', 'red', 1.25]]);
    const imgs = compareSeries(s, 'images', ['red', 'blue']);
    expect(imgs.map((x) => x.color)).toEqual(['red', 'red', 'blue', 'blue']);
    expect(new Set(imgs.map((x) => x.label)).size).toBe(4);
  });
});

describe('batch warnings are translated', () => {
  it('maps new backend warnings', () => {
    expect(warningKey('Разрешение ниже 512 px: по исследованию валидации …')).toEqual({
      key: 'research.warn.belowRes',
      vars: { px: '512' }
    });
    expect(warningKey('Изолированные пиксели: 3.4 % маски — вероятен шум')).toEqual({
      key: 'research.warn.isolated',
      vars: { pct: '3.4' }
    });
    expect(warningKey('JPEG — сжатие с потерями: артефакты')?.key).toBe('research.warn.jpeg');
    const t = (k: string, v?: Record<string, string | number>) => `${k}:${JSON.stringify(v || {})}`;
    expect(translateWarning('Изолированные пиксели: 2.0 % маски', t)).toBe('research.warn.isolated:{"pct":"2.0"}');
  });
});
