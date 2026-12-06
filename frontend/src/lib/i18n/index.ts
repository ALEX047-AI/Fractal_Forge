/**
 * Localisation (ru / en).
 *
 * Every entry is a pair [ru, en]. Namespaces live in ./ns/*.ts and are merged
 * automatically (each file default-exports a dictionary), so workspaces can add
 * their own strings without editing a shared file.
 */
export type Lang = 'ru' | 'en';
export type Pair = [string, string];
export type Dict = Record<string, Pair>;
/** Signature of the `t` function provided by the store. */
export type Translate = (key: string, vars?: Record<string, string | number>) => string;

const modules = import.meta.glob<{ default: Dict }>('./ns/*.ts', { eager: true });

export const DICT: Dict = Object.values(modules).reduce<Dict>((acc, m) => ({ ...acc, ...m.default }), {});

export const LANGS: { id: Lang; label: string; short: string }[] = [
  { id: 'ru', label: 'Русский', short: 'RU' },
  { id: 'en', label: 'English', short: 'EN' }
];

export function translate(lang: Lang, key: string, vars?: Record<string, string | number>): string {
  const entry = Object.prototype.hasOwnProperty.call(DICT, key) ? DICT[key] : undefined;
  let text = entry ? entry[lang === 'en' ? 1 : 0] : key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) text = text.split(`{${k}}`).join(String(v));
  }
  return text;
}

export function label(entry: Pair | string | undefined | null, lang: Lang): string {
  if (!entry) return '';
  if (typeof entry === 'string') return entry;
  return entry[lang === 'en' ? 1 : 0] || entry[0];
}
