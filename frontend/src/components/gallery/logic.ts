/** Pure gallery logic: item model, categories, filtering and state resolution. */
import type { ColorParams, FractalId, FractalParams, FractalSpec } from '../../api/types';
import { DEFAULT_COLOR, DEFAULT_PARAMS, paramsForFamily, sanitizeColor, sanitizeParams } from '../../lib/defaults';
import type { Preset, PresetCategory } from './presets';

export type ItemCategory = PresetCategory | 'formula';
export type GallerySource = 'preset' | 'saved' | 'bookmark' | 'discovery';
export type GalleryFilter = 'all' | PresetCategory | 'user' | 'favorites';

export const GALLERY_FILTERS: GalleryFilter[] = [
  'all',
  'escape',
  'newton',
  'lyapunov',
  'geometric',
  'ifs',
  'user',
  'favorites'
];

export interface GalleryItem {
  key: string;
  source: GallerySource;
  /** [ru, en] for presets, the same string twice for user items. */
  name: [string, string];
  family: FractalId;
  category: ItemCategory;
  params: Partial<FractalParams>;
  color?: Partial<ColorParams>;
  favorite: boolean;
  thumbnail?: string;
  ts: number;
  refId: string;
}

const CATEGORY: Record<FractalId, ItemCategory> = {
  mandelbrot: 'escape',
  julia: 'escape',
  burningship: 'escape',
  multibrot: 'escape',
  multijulia: 'escape',
  tricorn: 'escape',
  phoenix: 'escape',
  newton: 'newton',
  lyapunov: 'lyapunov',
  sierpinski: 'geometric',
  carpet: 'geometric',
  cantor: 'geometric',
  koch: 'geometric',
  dragon: 'geometric',
  fern: 'ifs',
  formula: 'formula'
};

export const FAMILY_IDS = Object.keys(CATEGORY) as FractalId[];

export function categoryOf(fid: string | undefined): ItemCategory {
  return (fid && CATEGORY[fid as FractalId]) || 'escape';
}

export function isFamily(fid: unknown): fid is FractalId {
  return typeof fid === 'string' && fid in CATEGORY;
}

/**
 * Library and project records come from files that may be hand-edited or written by older
 * versions; only records whose parameters name a known family are shown.
 */
export function hasFamilyParams(item: { params?: unknown }): boolean {
  const p = item.params;
  return typeof p === 'object' && p !== null && isFamily((p as { fractal?: unknown }).fractal);
}

/** Normalise a string for case-, accent- and ё-insensitive search. */
export function normalizeSearch(s: string): string {
  return s.toLowerCase().replace(/ё/g, 'е').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

/** Match against both language variants and the family id (so "julia" finds "Жюлиа"). */
export function matchesQuery(
  item: Pick<GalleryItem, 'name' | 'family'>,
  query: string,
  familyNames: string[] = []
): boolean {
  const q = normalizeSearch(query);
  if (!q) return true;
  const hay = normalizeSearch([item.name[0], item.name[1], item.family, ...familyNames].join(' | '));
  return q.split(' ').every((part) => hay.includes(part));
}

export function filterItems(
  items: GalleryItem[],
  filter: GalleryFilter,
  query: string,
  familyName?: (fid: FractalId) => string[]
): GalleryItem[] {
  return items.filter((it) => {
    if (filter === 'favorites') {
      if (!it.favorite) return false;
    } else if (filter === 'user') {
      if (it.source === 'preset') return false;
    } else if (filter !== 'all') {
      if (it.category !== filter) return false;
    }
    return matchesQuery(it, query, familyName ? familyName(it.family) : []);
  });
}

export const presetSourceTag = (id: string) => `preset:${id}`;

/**
 * Full parameters for a stored view: catalogue defaults of the family on top
 * of `base` (keeps the user's custom formula), then the stored values.
 */
export function resolveParams(
  p: Partial<FractalParams>,
  spec: FractalSpec | undefined,
  base: FractalParams = DEFAULT_PARAMS
): FractalParams {
  const family = isFamily(p.fractal) ? p.fractal : base.fractal;
  const start = spec ? paramsForFamily(spec, base) : { ...base, fractal: family, rotation: 0 };
  return sanitizeParams({ ...start, ...p, fractal: family });
}

export function resolveColor(c: Partial<ColorParams> | undefined): ColorParams {
  return sanitizeColor({ ...DEFAULT_COLOR, stops: null, ...(c || {}) });
}

export function presetToItem(p: Preset, favorite: boolean): GalleryItem {
  return {
    key: `preset-${p.id}`,
    source: 'preset',
    name: p.name,
    family: p.params.fractal,
    category: categoryOf(p.params.fractal),
    params: p.params,
    color: p.color,
    favorite,
    ts: 0,
    refId: p.id
  };
}
