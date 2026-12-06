/**
 * Display helpers for the Formula Lab. Nothing here evaluates a formula — parsing,
 * validation and iteration happen on the server (backend/formula). These helpers
 * only map server error positions back to the user's text, colour tokens for
 * display, check parameter names and pick a sensible initial view.
 */
import type { ViewLike } from '../../lib/view';

/** Same replacements, in the same order, as backend/formula/parser.py::normalize. */
const REPLACE: [string, string][] = [['·', '*'], ['×', '*'], ['−', '-'], ['÷', '/'], ['²', '^2'], ['³', '^3'], ['**', '^']];

const isSpace = (ch: string) => /\s/.test(ch);

/**
 * Normalise like the server and keep, for every character of the normalised text,
 * the index of the source character it came from. `map[text.length]` is the source
 * index just after the expression.
 */
export function normalizeWithMap(src: string): { text: string; map: number[] } {
  let chars: { ch: string; at: number }[] = Array.from(src).reduce<{ ch: string; at: number }[]>((acc, ch) => {
    const at = acc.length ? acc[acc.length - 1].at + acc[acc.length - 1].ch.length : 0;
    acc.push({ ch, at });
    return acc;
  }, []);
  const strip = (arr: typeof chars) => {
    let a = 0;
    let b = arr.length;
    while (a < b && isSpace(arr[a].ch)) a += 1;
    while (b > a && isSpace(arr[b - 1].ch)) b -= 1;
    return arr.slice(a, b);
  };
  chars = strip(chars);
  for (const [from, to] of REPLACE) {
    const fromChars = Array.from(from);
    const out: typeof chars = [];
    for (let i = 0; i < chars.length; ) {
      if (fromChars.every((c, k) => chars[i + k]?.ch === c)) {
        for (const c of Array.from(to)) out.push({ ch: c, at: chars[i].at });
        i += fromChars.length;
      } else {
        out.push(chars[i]);
        i += 1;
      }
    }
    chars = out;
  }
  const eq = chars.findIndex((c) => c.ch === '=');
  if (eq >= 0) chars = chars.slice(eq + 1);
  chars = strip(chars);
  const last = chars[chars.length - 1];
  const endAt = last ? last.at + last.ch.length : src.trimEnd().length;
  return { text: chars.map((c) => c.ch).join(''), map: [...chars.map((c) => c.at), endAt] };
}

/** Source index (UTF-16) of a server error position, clamped to the text. */
export function sourceIndex(src: string, position: number | null | undefined): number | null {
  if (position === null || position === undefined || !Number.isFinite(position) || position < 0) return null;
  const { map } = normalizeWithMap(src);
  const p = Math.min(Math.floor(position), map.length - 1);
  return Math.min(map[p] ?? src.length, src.length);
}

// ------------------------------------------------------------------ token colouring

export type TokenKind = 'var' | 'param' | 'fn' | 'const' | 'num' | 'op' | 'paren' | 'space' | 'other';
export interface Token { text: string; kind: TokenKind }

export function tokenize(src: string, functions: string[], constants: string[], variables: string[], params: string[]): Token[] {
  const fn = new Set(functions);
  const cs = new Set(constants);
  const vs = new Set(variables);
  const ps = new Set(params);
  const re = /(\s+)|(\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?i?|([A-Za-z_][A-Za-z0-9_]*)|([()])|([+\-*/^,=·×−÷²³])|(.)/gu;
  const out: Token[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const text = m[0];
    let kind: TokenKind = 'other';
    if (m[1]) kind = 'space';
    else if (m[2] !== undefined) kind = 'num';
    else if (m[3]) {
      const n = m[3].toLowerCase();
      kind = fn.has(n) ? 'fn' : cs.has(n) ? 'const' : vs.has(n) ? 'var' : ps.has(n) ? 'param' : 'other';
    } else if (m[4]) kind = 'paren';
    else if (m[5]) kind = 'op';
    out.push({ text, kind });
  }
  return out;
}

// ------------------------------------------------------------------ parameters

export const PARAM_NAME = /^[a-z][a-z0-9_]{0,15}$/;
export const MAX_PARAMS = 8;
export const FALLBACK_RESERVED = [
  'sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh', 'exp', 'log', 'sqrt', 'abs', 'conj', 're', 'im', 'arg', 'recip', 'pow',
  'i', 'pi', 'e', 'z', 'c', 'pixel'
];

/** i18n key of the problem with a new parameter name, or null when it is acceptable. */
export function paramNameError(name: string, existing: string[], reserved: string[]): string | null {
  if (!name) return 'flab.param.errEmpty';
  if (!PARAM_NAME.test(name)) return 'flab.param.errPattern';
  if (reserved.includes(name)) return 'flab.param.errReserved';
  if (existing.includes(name)) return 'flab.param.errDuplicate';
  if (existing.length >= MAX_PARAMS) return 'flab.param.errLimit';
  return null;
}

// ------------------------------------------------------------------ server messages

/**
 * The formula engine reports errors in Russian. Known messages are mapped to
 * i18n keys so the English UI shows English text; unknown ones are shown as is.
 */
const MESSAGES: [RegExp, string, string[]][] = [
  [/^Формула длиннее (\d+) символов$/, 'flab.srv.tooLong', ['n']],
  [/^Слишком большое число$/, 'flab.srv.bigNumber', []],
  [/^Недопустимый символ «(.+)»$/, 'flab.srv.badChar', ['a']],
  [/^Формула содержит слишком много элементов$/, 'flab.srv.tooManyTokens', []],
  [/^Ожидается «(.+)», найдено «(.*)»$/, 'flab.srv.expected', ['a', 'b']],
  [/^Формула слишком сложная/, 'flab.srv.tooComplex', []],
  [/^Слишком глубокая вложенность выражения$/, 'flab.srv.tooDeep', []],
  [/^Неизвестная функция «(.+)»$/, 'flab.srv.unknownFn', ['a']],
  [/^Функция «(.+)» принимает аргументов: (\d+)$/, 'flab.srv.arity', ['a', 'n']],
  [/^После «(.+)» ожидается «\(»$/, 'flab.srv.needParen', ['a']],
  [/^Неизвестная переменная «(.+)»$/, 'flab.srv.unknownVar', ['a']],
  [/^Неожиданный конец формулы$/, 'flab.srv.unexpectedEnd', []],
  [/^Неожиданный символ «(.+)»$/, 'flab.srv.unexpected', ['a']],
  [/^Недопустимое имя параметра «(.+)»$/, 'flab.srv.badParam', ['a']],
  [/^Пустая формула$/, 'flab.srv.empty', []],
  [/^Лишний фрагмент «(.+)» после конца выражения$/, 'flab.srv.tail', ['a']],
  [/^Формула не зависит от z/, 'flab.srv.noZ', []],
  [/^Формула линейна по z/, 'flab.srv.linear', []]
];

export function serverMessage(msg: string, t: (key: string, vars?: Record<string, string | number>) => string): string {
  for (const [re, key, names] of MESSAGES) {
    const m = re.exec(msg);
    if (m) {
      const vars: Record<string, string> = {};
      names.forEach((n, i) => {
        const v = m[i + 1] ?? '';
        vars[n] = v === 'конец формулы' ? t('flab.srv.endWord') : v;
      });
      return t(key, vars);
    }
  }
  return msg;
}

/** Name of the unknown variable in a server error, if that is the error. */
export function unknownVariable(msg: string | undefined | null): string | null {
  const m = msg ? /^Неизвестная переменная «(.+)»$/.exec(msg) : null;
  return m ? m[1] : null;
}

// ------------------------------------------------------------------ views

/** Hand-picked views for the built-in examples; generic defaults otherwise. */
const EXAMPLE_VIEWS: Record<string, ViewLike> = {
  quadratic: { center_x: -0.6, center_y: 0, span: 3.4 },
  cubic: { center_x: 0, center_y: 0, span: 3.0 },
  quartic: { center_x: -0.1, center_y: 0, span: 3.0 },
  julia: { center_x: 0, center_y: 0, span: 3.4 },
  sine: { center_x: 0, center_y: 0, span: 6.4 },
  exp: { center_x: 0, center_y: 0, span: 4 },
  lambda: { center_x: 0.5, center_y: 0, span: 1.5 },
  param: { center_x: -0.5, center_y: 0, span: 3.6 },
  magnet: { center_x: 1.3, center_y: 0, span: 6 },
  cosh: { center_x: 0, center_y: 0, span: 7 }
};

export function suggestView(mode: 'mandelbrot' | 'julia', exampleId?: string, view?: ExampleDoc['view'] | null): ViewLike {
  if (view && [view.center_x, view.center_y, view.span].every(Number.isFinite) && view.span > 0) {
    return { center_x: view.center_x, center_y: view.center_y, span: view.span, rotation: 0 };
  }
  if (exampleId && EXAMPLE_VIEWS[exampleId]) return { ...EXAMPLE_VIEWS[exampleId], rotation: 0 };
  return mode === 'julia' ? { center_x: 0, center_y: 0, span: 3.6, rotation: 0 } : { center_x: -0.5, center_y: 0, span: 4, rotation: 0 };
}

// ------------------------------------------------------------------ diagnostics: suggestions and quick fixes

/** Name of the unknown function in a server error, if that is the error. */
export function unknownFunction(msg: string | undefined | null): string | null {
  const m = msg ? /^Неизвестная функция «(.+)»$/.exec(msg) : null;
  return m ? m[1] : null;
}

/** Optimal-string-alignment (Damerau–Levenshtein) distance: insert, delete, substitute, swap neighbours. */
export function editDistance(a: string, b: string): number {
  const n = a.length;
  const m = b.length;
  const d: number[][] = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[n][m];
}

/** Common spellings from other tools mapped to the formula language. */
const ALIASES: Record<string, string> = {
  ln: 'log', sine: 'sin', cosine: 'cos', tg: 'tan', sh: 'sinh', ch: 'cosh', th: 'tanh',
  real: 're', imag: 'im', angle: 'arg', phase: 'arg', modulus: 'abs', mod: 'abs', conjugate: 'conj', power: 'pow',
  inv: 'recip', reciprocal: 'recip', j: 'i', z0: 'z', zn: 'z'
};

/**
 * Up to `max` known names close to an unknown identifier: aliases first, then names
 * within edit distance 1 (2 for names of 5+ letters) or sharing a 3-letter prefix.
 */
export function suggestNames(name: string, candidates: string[], max = 3): string[] {
  const n = name.toLowerCase();
  const pool = Array.from(new Set(candidates.map((c) => c.toLowerCase()))).filter((c) => c !== n);
  const scored: { c: string; s: number }[] = [];
  const alias = ALIASES[n];
  if (alias && pool.includes(alias)) scored.push({ c: alias, s: -1 });
  const limit = n.length >= 5 ? 2 : 1;
  for (const c of pool) {
    if (c === alias) continue;
    const d = editDistance(n, c);
    if (d <= limit) scored.push({ c, s: d });
    else if (n.length >= 3 && c.length >= 3 && (c.startsWith(n.slice(0, 3)) || n.startsWith(c))) scored.push({ c, s: 3 });
  }
  scored.sort((a, b) => a.s - b.s || a.c.length - b.c.length || a.c.localeCompare(b.c));
  return scored.slice(0, max).map((x) => x.c);
}

/** Replace the identifier that starts at `index` in `src` (case-insensitive match of `name`). */
export function replaceIdentifierAt(src: string, index: number, name: string, replacement: string): string | null {
  if (index < 0 || index > src.length) return null;
  if (src.slice(index, index + name.length).toLowerCase() !== name.toLowerCase()) return null;
  const after = src[index + name.length];
  if (after !== undefined && /[A-Za-z0-9_]/.test(after)) return null;
  return src.slice(0, index) + replacement + src.slice(index + name.length);
}

/**
 * Quick fix for implicit multiplication (``2z``, ``(z+1)(z-1)``, ``2sin(z)``): if the error
 * points at a name, a number or "(" directly after a number, a name or ")", insert "*".
 * Returns the fixed text or null when the pattern does not apply.
 */
export function implicitMultiplicationFix(src: string, index: number | null): string | null {
  if (index === null || index <= 0 || index >= src.length) return null;
  const cur = src[index];
  if (!/[A-Za-z_(0-9.]/.test(cur)) return null;
  let k = index - 1;
  while (k >= 0 && /\s/.test(src[k])) k -= 1;
  if (k < 0) return null;
  const prev = src[k];
  const spaced = k < index - 1;
  const ok = /[0-9.)]/.test(prev) || (/[A-Za-z_]/.test(prev) && (spaced || !/[0-9.]/.test(cur)));
  return ok ? `${src.slice(0, k + 1)}*${src.slice(k + 1)}` : null;
}

/** Engine label for the status line (`numba` → "JIT", anything else → "NumPy"). */
export function engineLabel(engine: string | null | undefined): 'JIT' | 'NumPy' | null {
  if (!engine) return null;
  return engine === 'numba' ? 'JIT' : 'NumPy';
}

// ------------------------------------------------------------------ library

/** Optional documentation fields that the server adds to library examples. */
export interface ExampleDoc {
  family?: string;
  description?: [string, string];
  view?: { center_x: number; center_y: number; span: number };
}

export const FAMILY_ORDER = ['classic', 'parametric', 'rational', 'newton', 'exotic'];

/** Group examples by family, in a fixed order; unknown families go last, original order kept inside groups. */
export function groupExamples<T extends { family?: string }>(examples: T[]): { family: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const e of examples) {
    const f = e.family || 'other';
    if (!groups.has(f)) groups.set(f, []);
    groups.get(f)!.push(e);
  }
  const rank = (f: string) => {
    const i = FAMILY_ORDER.indexOf(f);
    return i < 0 ? FAMILY_ORDER.length : i;
  };
  return Array.from(groups, ([family, items]) => ({ family, items })).sort((a, b) => rank(a.family) - rank(b.family));
}

/** Case-insensitive filter over id, formula and both names/descriptions. */
export function filterExamples<T extends { id: string; formula: string; name: [string, string] } & ExampleDoc>(examples: T[], query: string): T[] {
  const q = query.trim().toLowerCase();
  if (!q) return examples;
  return examples.filter((e) =>
    [e.id, e.formula, ...e.name, ...(e.description || [])].some((s) => s.toLowerCase().includes(q)));
}
