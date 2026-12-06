import type { InverseCandidate, InverseCatalog } from '../../api/inverse';
import {
  DEFAULT_SETTINGS,
  brief,
  buildJobBody,
  fmtComplex,
  candidatesCsv,
  cleanTrace,
  csvCell,
  fmtFree,
  freeValue,
  fmtNum,
  improvement,
  localizedAmbiguity,
  localizedNotes,
  restoreSettings,
  settingsErrors,
  settingsFromCatalog,
  slugify,
  sortCandidates,
  startPoint,
  toggleFamily
} from './lib';

const metrics = (iou: number, ssim: number | null = 0.9, boundary: number | null = 1) => ({
  iou,
  dice: (2 * iou) / (1 + iou),
  pixel_accuracy: 0.99,
  normalized_error: 1 - iou,
  boundary_mean_px: boundary,
  boundary_hd95_px: 2,
  ssim,
  roi_error: null,
  outside_error: null,
  protected_error: null
});
const cand = (rank: number, loss: number, iou: number, extra: Partial<InverseCandidate> = {}): InverseCandidate => ({
  rank,
  family: 'julia',
  params: { fractal: 'julia', c_re: -0.4, c_im: 0.6 },
  free: { c_re: -0.4, c_im: 0.6 },
  formula: 'z ↦ z² + c,  c = −0.4000 + 0.6000i',
  loss,
  complexity: 2,
  metrics: metrics(iou),
  mask: '',
  diff: '',
  ambiguous_with: [],
  ...extra
});

const catalog: InverseCatalog = {
  families: [
    {
      id: 'julia',
      name: ['Жюлиа', 'Julia'],
      formula: 'z² + c',
      params: [
        { name: 'c_re', lo: -2, hi: 0.6 },
        { name: 'c_im', lo: -1.2, hi: 1.2 }
      ],
      complexity: 2
    },
    { id: 'multibrot', name: 'Multibrot', formula: 'z^d + c', params: [{ name: 'power', lo: 2, hi: 6 }], complexity: 3 }
  ],
  methods: ['multilevel', 'differential_evolution', 'random'],
  defaults: {
    families: ['julia'],
    method: 'differential_evolution',
    budget: 900,
    seed: 7,
    resolution: 64,
    weights: { roi: 3, protected: 5, global: 1, complexity: 0.02 },
    align: 'similarity',
    top_k: 4
  }
};

describe('settings', () => {
  it('takes defaults from the catalogue', () => {
    const s = settingsFromCatalog(catalog);
    expect(s.method).toBe('differential_evolution');
    expect(s.budget).toBe(900);
    expect(s.weights.protected).toBe(5);
    expect(s.align).toBe('similarity');
    expect(s.edit_resolution).toBe(DEFAULT_SETTINGS.edit_resolution);
  });
  it('toggles families', () => {
    expect(toggleFamily(['julia'], 'multibrot')).toEqual(['julia', 'multibrot']);
    expect(toggleFamily(['julia', 'multibrot'], 'julia')).toEqual(['multibrot']);
  });
  it('reports blocking errors', () => {
    expect(settingsErrors(DEFAULT_SETTINGS, 10, 100)).toEqual([]);
    expect(settingsErrors({ ...DEFAULT_SETTINGS, families: [] }, 0, 100)).toEqual([
      'inverse.err.noFamily',
      'inverse.err.emptyTarget'
    ]);
    expect(settingsErrors(DEFAULT_SETTINGS, 100, 100)).toEqual(['inverse.err.fullTarget']);
  });
  it('restores stored settings tolerantly', () => {
    const s = restoreSettings({
      budget: 300,
      weights: { roi: 9, bogus: 1 },
      align: 'weird',
      edit_resolution: 999,
      local: true
    });
    expect(s.budget).toBe(300);
    expect(s.weights.roi).toBe(9);
    expect(s.weights.global).toBe(DEFAULT_SETTINGS.weights.global);
    expect(s.align).toBe('none');
    expect(s.edit_resolution).toBe(DEFAULT_SETTINGS.edit_resolution);
    expect(s.local).toBe(true);
    expect(restoreSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
});

describe('job body', () => {
  const layers = { target: 'data:t', roi: null, protected: 'data:p' };
  const view = { center_x: 0.1, center_y: -0.2, span: 3, rotation: 0 };
  it('sends start and radius only for a local search with a valid start', () => {
    const start = startPoint(catalog, ['julia'], { fractal: 'julia', c_re: -0.4, c_im: 0.6, max_iter: 200 });
    expect(start).toEqual({ c_re: -0.4, c_im: 0.6 });
    const global = buildJobBody(DEFAULT_SETTINGS, layers, view, start);
    expect(global.start).toBeNull();
    expect(global.local_radius).toBeNull();
    const local = buildJobBody({ ...DEFAULT_SETTINGS, local: true, local_radius: 0.05 }, layers, view, start);
    expect(local.start).toEqual(start);
    expect(local.local_radius).toBe(0.05);
    expect(local.protected).toBe('data:p');
    expect(local.base).toEqual({ max_iter: DEFAULT_SETTINGS.max_iter, escape_radius: DEFAULT_SETTINGS.escape_radius });
    const noStart = buildJobBody({ ...DEFAULT_SETTINGS, local: true }, layers, view, null);
    expect(noStart.start).toBeNull();
  });
  it('collects the free parameters of the selected families only', () => {
    expect(startPoint(catalog, ['multibrot'], { fractal: 'julia', c_re: -0.4, c_im: 0.6, power: 3 })).toEqual({
      power: 3
    });
    expect(startPoint(catalog, [], { c_re: 1 })).toBeNull();
    expect(startPoint(null, ['julia'], { c_re: 1, c_im: 0 })).toBeNull();
  });
  it('reads template coefficients from formula_params', () => {
    expect(freeValue({ formula_params: { a: [0.01, -0.02] } }, 'a_im')).toBe(-0.02);
    expect(freeValue({ phoenix_re: -0.5 }, 'phoenix_re')).toBe(-0.5);
    expect(freeValue({ c_re: NaN }, 'c_re')).toBeNull();
  });
});

describe('result sorting and formatting', () => {
  const list = [
    cand(1, 0.01, 0.97),
    cand(2, 0.05, 0.99),
    cand(3, 0.02, 0.9, { metrics: { ...metrics(0.9, null, null) } })
  ];
  it('sorts by loss ascending and IoU descending', () => {
    expect(sortCandidates(list, 'loss').map((c) => c.rank)).toEqual([1, 3, 2]);
    expect(sortCandidates(list, 'iou').map((c) => c.rank)).toEqual([2, 1, 3]);
  });
  it('puts missing values last', () => {
    expect(sortCandidates(list, 'ssim').map((c) => c.rank)).toEqual([1, 2, 3]);
    expect(sortCandidates(list, 'boundary')[2].rank).toBe(3);
  });
  it('does not mutate the input', () => {
    sortCandidates(list, 'iou');
    expect(list.map((c) => c.rank)).toEqual([1, 2, 3]);
  });
  it('formats numbers', () => {
    expect(fmtNum(null)).toBe('—');
    expect(fmtNum(0.123456, 3)).toBe('0.123');
    expect(fmtNum(1e-7, 3)).toBe('1.00e-7');
    expect(fmtFree({ c_re: -0.4, c_im: 0.6 }, 2)).toBe('c_re = -0.40, c_im = 0.60');
  });
  it('computes the improvement over the baseline', () => {
    expect(improvement(0.02, 0.08)).toBeCloseTo(0.75);
    expect(improvement(0.1, 0.08)).toBeCloseTo(-0.25);
    expect(improvement(null, 0.1)).toBeNull();
    expect(improvement(0.1, 0)).toBeNull();
  });
  it('cleans the convergence trace', () => {
    expect(
      cleanTrace([
        { evals: 200, best_loss: 0.3 },
        { evals: 100, best_loss: 0.2 },
        { evals: 300, best_loss: NaN }
      ])
    ).toEqual([
      { evals: 100, best_loss: 0.2 },
      { evals: 200, best_loss: 0.2 }
    ]);
    expect(cleanTrace(null)).toEqual([]);
  });
});

describe('CSV builder', () => {
  it('escapes cells', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell(null)).toBe('');
    expect(csvCell(NaN)).toBe('');
    expect(csvCell([2, 3])).toBe('2 3');
  });
  it('writes one row per candidate with free params as columns', () => {
    const csv = candidatesCsv([
      cand(1, 0.01, 0.97, { ambiguous_with: [2] }),
      cand(2, 0.02, 0.95, { family: 'multibrot', free: { power: 3 } })
    ]);
    const lines = csv.trim().split('\r\n');
    expect(lines).toHaveLength(3);
    const header = lines[0].split(',');
    expect(header.slice(0, 6)).toEqual(['rank', 'family', 'formula', 'c_re', 'c_im', 'power']);
    expect(header).toContain('protected_error');
    expect(lines[1]).toContain('"z ↦ z² + c,  c = −0.4000 + 0.6000i"');
    expect(lines[1].endsWith(',2,2')).toBe(true); // complexity, ambiguous_with
    expect(lines[2].split(',')[0]).toBe('2');
  });
  it('slugifies names', () => {
    expect(slugify('Спираль  c=-0.4+0.6i')).toBe('спираль_c_0_4_0_6i');
    expect(slugify('***')).toBe('inverse');
  });
});

describe('brief', () => {
  it('summarises loose values', () => {
    expect(brief({ c_re: -0.4, c_im: 0.6 })).toBe('c_re=-0.4, c_im=0.6');
    expect(brief({ formula: 'z²+c', free: {} })).toBe('z²+c');
    expect(brief(0.123456789)).toBe('0.12346');
    expect(brief(null)).toBe('—');
    expect(brief(true)).toBe('✓');
    expect(brief('x'.repeat(200), 10)).toHaveLength(10);
  });
});

describe('fmtComplex', () => {
  it('formats [re, im] pairs', () => {
    expect(fmtComplex([-0.123, 0.745], 3)).toBe('-0.123 + 0.745i');
    expect(fmtComplex([0.3, -0.5], 1)).toBe('0.3 − 0.5i');
    expect(fmtComplex(null)).toBe('—');
  });
});

describe('localized notes', () => {
  const note = (ru: string, en: string) => ({ code: 'note_x', params: {}, text: { ru, en } });
  it('prefers notes_i18n in the UI language', () => {
    const r = { notes: ['старое'], notes_i18n: [note('цель недостижима', 'target is unreachable')] };
    expect(localizedNotes(r, 'en')).toEqual(['target is unreachable']);
    expect(localizedNotes(r, 'ru')).toEqual(['цель недостижима']);
  });
  it('falls back to plain notes for results saved before notes_i18n existed', () => {
    expect(localizedNotes({ notes: ['только русский'] }, 'en')).toEqual(['только русский']);
    expect(localizedNotes({ notes: ['a'], notes_i18n: [] }, 'en')).toEqual(['a']);
  });
  it('falls back to Russian when an English text is empty', () => {
    expect(localizedNotes({ notes: [], notes_i18n: [note('только ru', '')] }, 'en')).toEqual(['только ru']);
  });
  it('localises the ambiguity message', () => {
    const parts = [note('неоднозначно', 'ambiguous')];
    expect(
      localizedAmbiguity(
        { ambiguity: 'неоднозначно', ambiguity_i18n: { text: { ru: 'неоднозначно', en: 'ambiguous' } } },
        'en'
      )
    ).toBe('ambiguous');
    expect(localizedAmbiguity({ ambiguity: 'неоднозначно', ambiguity_i18n: { text: parts[0].text } }, 'ru')).toBe(
      'неоднозначно'
    );
    expect(localizedAmbiguity({ ambiguity: 'старое' }, 'en')).toBe('старое');
    expect(localizedAmbiguity({ ambiguity: null, ambiguity_i18n: null }, 'en')).toBeNull();
  });
});
