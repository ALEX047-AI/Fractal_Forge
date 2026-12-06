/** Every i18n key used by Inverse Fractal Design has non-empty Russian and English text. */
import { DICT } from '../../lib/i18n';
import { JULIA_PRESETS, SORT_KEYS, WEIGHT_KEYS } from './lib';

const sources = {
  ...import.meta.glob('./*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../pages/Inverse.tsx', { query: '?raw', import: 'default', eager: true })
} as Record<string, string>;

const dynamicKeys = [
  'nav.inverse',
  ...['brush', 'eraser', 'fill', 'roi', 'roiRect', 'protect'].map((k) => `inverse.tool.${k}`),
  ...['multilevel', 'differential_evolution', 'random'].flatMap((m) => [
    `inverse.method.${m}`,
    `inverse.method.${m}.help`
  ]),
  ...['none', 'similarity'].flatMap((a) => [`inverse.align.${a}`, `inverse.align.${a}.help`]),
  ...['side', 'slider', 'blink', 'diff'].map((m) => `inverse.cmp.${m}`),
  ...['what', 'masks', 'search', 'loss', 'candidates', 'mirror', 'reproducible'].map((k) => `inverse.help.${k}`),
  ...JULIA_PRESETS.map((p) => `inverse.preset.${p.id}`),
  ...SORT_KEYS.map((k) => `inverse.sort.${k}`),
  ...WEIGHT_KEYS.flatMap((k) => [`inverse.w.${k}`, `inverse.w.${k}.help`]),
  ...['roi_error', 'outside_error', 'protected_error'].map((k) => `inverse.m.${k}`),
  ...['noSource', 'noFamily', 'emptyTarget', 'fullTarget', 'budget'].map((k) => `inverse.err.${k}`)
];

describe('i18n coverage of inverse design', () => {
  const files = Object.entries(sources).filter(([name]) => !name.endsWith('.test.ts'));
  it('found the source files', () => {
    expect(files.length).toBeGreaterThan(8);
  });
  const staticKeys = new Set<string>();
  for (const [, src] of files) for (const m of src.matchAll(/\bt\('([\w.]+)'/g)) staticKeys.add(m[1]);
  it.each([...staticKeys, ...dynamicKeys])('%s is translated', (key) => {
    const entry = DICT[key];
    expect(entry, key).toBeDefined();
    expect(entry[0].trim().length).toBeGreaterThan(0);
    expect(entry[1].trim().length).toBeGreaterThan(0);
  });
});
