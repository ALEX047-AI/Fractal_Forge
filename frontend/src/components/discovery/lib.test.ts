import type { DiscoveryCandidate } from '../../api/types';
import {
  COMPARE_MAX,
  candidateCsvRows,
  compareRows,
  evaluationsToBest,
  fmtParam,
  freshSeed,
  rowError,
  sortCandidates,
  spacePayload,
  spaceRows,
  toggleCompare
} from './lib';

const cand = (rank: number, score: number, entropy: number, dimRaw: number | null = 1.3): DiscoveryCandidate => ({
  rank,
  index: rank * 10,
  thumbnail: '',
  params: { fractal: 'julia', c_re: -0.7 + rank / 100, c_im: 0.27 },
  metrics: {
    score,
    entropy,
    edge_density: 0.5,
    complexity: 0.5,
    diversity: 0.5,
    dimension: 0.3,
    dimension_raw: dimRaw,
    inside_fraction: 0.1
  }
});

describe('search space', () => {
  const rows = spaceRows({ c_re: [-1.6, 0.6, 'lin', 'float'], span: [0.001, 1, 'log', 'float'] });
  it('initialises rows from the catalogue', () => {
    expect(rows.map((r) => r.key)).toEqual(['c_re', 'span']);
    expect(rows.every((r) => r.enabled)).toBe(true);
  });
  it('validates ranges', () => {
    expect(rowError(rows[0])).toBeNull();
    expect(rowError({ ...rows[0], lo: 1, hi: 1 })).toBe('range');
    expect(rowError({ ...rows[1], lo: 0 })).toBe('logPositive');
  });
  it('sends only enabled, valid rows', () => {
    expect(spacePayload([{ ...rows[0], enabled: false }, rows[1]])).toEqual({ span: [0.001, 1, 'log', 'float'] });
    expect(spacePayload([{ ...rows[0], hi: -5 }])).toEqual({});
  });
});

describe('sorting', () => {
  const list = [cand(1, 0.9, 0.2), cand(2, 0.8, 0.9), cand(3, 0.8, 0.5, null)];
  it('sorts by score descending, ties by rank', () => {
    expect(sortCandidates(list, 'score', 'desc').map((c) => c.rank)).toEqual([1, 2, 3]);
  });
  it('sorts by any metric in both directions', () => {
    expect(sortCandidates(list, 'entropy', 'desc').map((c) => c.rank)).toEqual([2, 3, 1]);
    expect(sortCandidates(list, 'entropy', 'asc').map((c) => c.rank)).toEqual([1, 3, 2]);
  });
  it('puts missing values last', () => {
    expect(
      sortCandidates(list, 'dimension_raw', 'asc')
        .map((c) => c.rank)
        .slice(-1)[0]
    ).toBe(3);
    expect(
      sortCandidates(list, 'dimension_raw', 'desc')
        .map((c) => c.rank)
        .slice(-1)[0]
    ).toBe(3);
  });
  it('does not mutate the input', () => {
    const copy = [...list];
    sortCandidates(list, 'entropy', 'asc');
    expect(list).toEqual(copy);
  });
});

describe('CSV rows', () => {
  it('contains metrics and searched parameters', () => {
    const [r] = candidateCsvRows([cand(1, 0.9, 0.2)], ['c_re', 'c_im']);
    expect(r).toMatchObject({ rank: 1, evaluation: 10, score: 0.9, entropy: 0.2, p_c_im: 0.27, fractal: 'julia' });
    expect(r).toHaveProperty('p_c_re');
    expect(r).toHaveProperty('dimension_raw', 1.3);
  });
});

describe('misc', () => {
  it('finds the evaluation where the best score was reached', () => {
    expect(evaluationsToBest([0.1, 0.3, 0.3, 0.5, 0.5])).toBe(4);
    expect(evaluationsToBest([])).toBeNull();
  });
  it('generates seeds in the backend range', () => {
    expect(freshSeed(() => 0)).toBe(0);
    expect(freshSeed(() => 0.999999999)).toBeLessThanOrEqual(2147483647);
  });
  it('formats parameters', () => {
    expect(fmtParam(3)).toBe('3');
    expect(fmtParam(-0.7)).toBe('-0.7');
    expect(fmtParam(0.00001234)).toBe('1.2340e-5');
  });
});

describe('comparison', () => {
  it('toggles candidates and caps the selection', () => {
    let sel: number[] = [];
    for (const r of [1, 2, 3, 4, 5]) sel = toggleCompare(sel, r);
    expect(sel).toEqual([1, 2, 3, 4]);
    expect(sel.length).toBe(COMPARE_MAX);
    expect(toggleCompare(sel, 2)).toEqual([1, 3, 4]);
  });
  it('builds one row per metric and marks a unique maximum of weighted criteria only', () => {
    const a = cand(1, 0.9, 0.2);
    const b = { ...cand(2, 0.8, 0.9), metrics: { ...cand(2, 0.8, 0.9).metrics, inside_fraction: 0.5 } };
    const rows = compareRows([a, b]);
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(by.score.max).toBe(0);
    expect(by.entropy.max).toBe(1);
    expect(by.edge_density.max).toBeNull(); // tie: nothing is marked
    expect(by.inside_fraction.max).toBeNull(); // descriptive values are never marked
    expect(by.inside_fraction.values).toEqual([0.1, 0.5]);
    expect(by.boundary_fraction.values).toEqual([null, null]); // older runs without the extra metric
  });
});
