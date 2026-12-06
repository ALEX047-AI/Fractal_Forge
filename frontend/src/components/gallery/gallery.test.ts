import { describe, expect, it } from 'vitest';
import { DEFAULT_PARAMS } from '../../lib/defaults';
import {
  FAMILY_IDS,
  categoryOf,
  filterItems,
  matchesQuery,
  normalizeSearch,
  presetToItem,
  resolveParams,
  type GalleryItem
} from './logic';
import { PALETTE_IDS, PRESETS, PRESET_CATEGORIES } from './presets';

describe('gallery presets', () => {
  it('has at least 16 presets with unique ids', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(16);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
  });

  it('every preset has a valid family, palette, category and finite numeric params', () => {
    for (const p of PRESETS) {
      expect(FAMILY_IDS).toContain(p.params.fractal);
      expect(PALETTE_IDS).toContain(p.color.palette);
      expect(PRESET_CATEGORIES).toContain(p.category);
      expect(categoryOf(p.params.fractal)).toBe(p.category);
      for (const [k, v] of Object.entries(p.params)) {
        expect(k in DEFAULT_PARAMS, `${p.id}: unknown parameter ${k}`).toBe(true);
        if (typeof v === 'number') expect(Number.isFinite(v), `${p.id}.${k}`).toBe(true);
      }
      expect(p.params.span === undefined || p.params.span > 0).toBe(true);
    }
  });

  it('quadratic families state power = 2 explicitly (the shared default is 3)', () => {
    for (const p of PRESETS.filter((x) => x.params.fractal === 'mandelbrot' || x.params.fractal === 'julia')) {
      expect(p.params.power, p.id).toBe(2);
    }
  });

  it('names and notes exist in both languages', () => {
    for (const p of PRESETS) {
      for (const pair of [p.name, p.note]) {
        expect(pair[0].length).toBeGreaterThan(1);
        expect(pair[1].length).toBeGreaterThan(1);
      }
    }
  });

  it('famous coordinates are kept (Seahorse Valley, Siegel disk)', () => {
    const sea = PRESETS.find((p) => p.id === 'seahorse-valley')!;
    expect(sea.params.center_x).toBeCloseTo(-0.743643887, 9);
    expect(sea.params.center_y).toBeCloseTo(0.131825904, 9);
    const siegel = PRESETS.find((p) => p.id === 'siegel-disk')!;
    expect(siegel.params.c_re).toBeCloseTo(-0.390540870218399, 12);
    expect(siegel.params.c_im).toBeCloseTo(-0.586787907346969, 12);
  });
});

describe('gallery filtering', () => {
  const items: GalleryItem[] = PRESETS.map((p) => presetToItem(p, p.id === 'tricorn'));
  const user: GalleryItem = {
    ...items[0],
    key: 'saved-1',
    source: 'saved',
    name: ['Мой вид', 'Мой вид'],
    refId: '1',
    favorite: true
  };
  const rabbit = items.find((i) => i.refId === 'douady-rabbit')!;

  it('normalises case, ё and diacritics', () => {
    expect(normalizeSearch('  Ёлка  ÉCOLE ')).toBe('елка ecole');
  });

  it('searches both languages and the family id', () => {
    expect(matchesQuery(rabbit, 'кролик')).toBe(true);
    expect(matchesQuery(rabbit, 'RABBIT')).toBe(true);
    expect(matchesQuery(rabbit, 'julia')).toBe(true);
    expect(matchesQuery(rabbit, 'koch')).toBe(false);
  });

  it('filters by category, user and favourites', () => {
    const all = [...items, user];
    expect(filterItems(all, 'newton', '').every((i) => i.family === 'newton')).toBe(true);
    expect(filterItems(all, 'geometric', '').length).toBe(5);
    expect(filterItems(all, 'ifs', '').map((i) => i.family)).toEqual(['fern']);
    expect(filterItems(all, 'user', '')).toEqual([user]);
    expect(
      filterItems(all, 'favorites', '')
        .map((i) => i.key)
        .sort()
    ).toEqual(['preset-tricorn', 'saved-1']);
    expect(filterItems(all, 'all', 'серпинского').length).toBe(2);
  });

  it('resolveParams applies family defaults then stored values', () => {
    const p = resolveParams({ fractal: 'julia', c_re: 0, c_im: 1, power: 2 }, undefined, {
      ...DEFAULT_PARAMS,
      rotation: 90
    });
    expect(p.fractal).toBe('julia');
    expect(p.c_im).toBe(1);
    expect(p.rotation).toBe(0);
    expect(p.power).toBe(2);
  });
});
