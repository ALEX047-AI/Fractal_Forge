/**
 * Every i18n key used by the Research Lab and Discovery exists in the dictionary
 * with non-empty Russian and English text.
 */
import { DICT } from '../../lib/i18n';
import { SORT_KEYS, WEIGHT_KEYS } from '../discovery/lib';

const sources = {
  ...import.meta.glob('./*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../discovery/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob('../../pages/{Research,Discovery}.tsx', { query: '?raw', import: 'default', eager: true })
} as Record<string, string>;

const dynamicKeys = [
  ...['set', 'boundary', 'exterior'].flatMap((x) => [`research.target.${x}`, `research.target.${x}.help`]),
  ...['measure', 'image', 'batch', 'studies', 'resolution', 'sensitivity', 'compare', 'validation', 'experiments'].map(
    (x) => `research.tab.${x}`
  ),
  ...['measure', 'image', 'resolution', 'sensitivity', 'compare', 'other'].map((x) => `research.exp.kind.${x}`),
  ...['queued', 'running', 'completed', 'failed', 'cancelled'].map((x) => `job.${x}`),
  ...SORT_KEYS.map((k) => `discovery.metric.${k}`),
  ...[...WEIGHT_KEYS, 'score', 'inside_fraction', 'dimension_raw'].map((k) => `discovery.metric.${k}.help`),
  ...['random', 'evolution'].flatMap((s) => [`discovery.strategy.${s}`, `discovery.strategy.${s}.help`]),
  'discovery.space.range',
  'discovery.space.logPositive',
  ...['fewScales', 'lowR2', 'filled', 'lowRes', 'escapeSet', 'precision', 'image', 'belowRes', 'isolated', 'jpeg'].map(
    (k) => `research.warn.${k}`
  ),
  ...['type', 'size', 'empty', 'count', 'duplicate'].map((k) => `research.batch.reject.${k}`)
];

describe('i18n coverage of research / discovery', () => {
  const files = Object.entries(sources).filter(([name]) => !name.endsWith('.test.ts'));
  it('found the source files', () => {
    expect(files.length).toBeGreaterThan(10);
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
