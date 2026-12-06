import { describe, expect, it } from 'vitest';
import {
  FALLBACK_RESERVED,
  editDistance,
  engineLabel,
  filterExamples,
  groupExamples,
  implicitMultiplicationFix,
  normalizeWithMap,
  paramNameError,
  replaceIdentifierAt,
  sourceIndex,
  suggestNames,
  suggestView,
  tokenize,
  unknownName
} from './formulaText';

describe('normalizeWithMap', () => {
  it('mirrors the server normalisation', () => {
    expect(normalizeWithMap('  z² + c ').text).toBe('z^2 + c');
    expect(normalizeWithMap('z**3 − c').text).toBe('z^3 - c');
    expect(normalizeWithMap('f(z) = z^2 + c').text).toBe('z^2 + c');
  });
  it('maps normalised positions back to the source', () => {
    const src = 'f(z) = z² + q';
    const { text, map } = normalizeWithMap(src);
    const pos = text.indexOf('q');
    expect(src[map[pos]]).toBe('q');
  });
});

describe('sourceIndex', () => {
  it('locates the offending character in the original text', () => {
    // server: "z^2 + $c" -> position 6 in normalised text
    expect(sourceIndex('  z^2 + $c', 6)).toBe(8);
    expect(sourceIndex('z² + $', 6)).toBe(5);
  });
  it('matches positions reported by the real server', () => {
    // captured from POST /api/formula/validate
    const a = 'f(z) = z² + $';
    expect(a[sourceIndex(a, 6)!]).toBe('$');
    const b = 'z·z − c ÷ 2 + #';
    expect(b[sourceIndex(b, 14)!]).toBe('#');
    const c = 'z^2 + c) ';
    expect(c[sourceIndex(c, 7)!]).toBe(')');
  });
  it('clamps end-of-input positions', () => {
    const src = 'z^2 +   ';
    expect(sourceIndex(src, 5)).toBe(5);
    expect(sourceIndex(src, 999)).toBe(5);
    expect(sourceIndex(src, null)).toBeNull();
  });
});

describe('tokenize', () => {
  it('classifies tokens for display only', () => {
    const toks = tokenize('z^2 + a*sin(z) + 2.5i + pi', ['sin'], ['pi', 'i'], ['z', 'c'], ['a']).filter(
      (x) => x.kind !== 'space'
    );
    expect(toks.map((x) => x.kind)).toEqual([
      'var',
      'op',
      'num',
      'op',
      'param',
      'op',
      'fn',
      'paren',
      'var',
      'paren',
      'op',
      'num',
      'op',
      'const'
    ]);
    expect(toks.map((x) => x.text).join('')).toBe('z^2+a*sin(z)+2.5i+pi');
  });
});

describe('paramNameError', () => {
  it('enforces the server naming rules', () => {
    expect(paramNameError('a', [], FALLBACK_RESERVED)).toBeNull();
    expect(paramNameError('k_1', ['a'], FALLBACK_RESERVED)).toBeNull();
    expect(paramNameError('', [], FALLBACK_RESERVED)).toBe('flab.param.errEmpty');
    expect(paramNameError('1a', [], FALLBACK_RESERVED)).toBe('flab.param.errPattern');
    expect(paramNameError('Alpha', [], FALLBACK_RESERVED)).toBe('flab.param.errPattern');
    expect(paramNameError('a'.repeat(17), [], FALLBACK_RESERVED)).toBe('flab.param.errPattern');
    expect(paramNameError('sin', [], FALLBACK_RESERVED)).toBe('flab.param.errReserved');
    expect(paramNameError('z', [], FALLBACK_RESERVED)).toBe('flab.param.errReserved');
    expect(paramNameError('a', ['a'], FALLBACK_RESERVED)).toBe('flab.param.errDuplicate');
    expect(paramNameError('q', ['a', 'b', 'd', 'f', 'g', 'h', 'j', 'k'], FALLBACK_RESERVED)).toBe(
      'flab.param.errLimit'
    );
  });
});

describe('unknown names in server errors', () => {
  // The server localises the text; the client relies only on the code, params and position.
  const err = (code: string, position: number | null, params?: Record<string, unknown>) => ({
    ok: false,
    error: 'localised text',
    code,
    position,
    params
  });
  it('takes the name from params when present', () => {
    expect(unknownName(err('formula_unknown_variable', 0, { name: 'a' }), 'a*z', 'formula_unknown_variable')).toBe('a');
  });
  it('reads the identifier at the error position otherwise', () => {
    expect(unknownName(err('formula_unknown_function', 0), 'sine(z) + c', 'formula_unknown_function')).toBe('sine');
    // the position refers to the normalised text 'z^2 + q'
    expect(unknownName(err('formula_unknown_variable', 6), 'z² + q', 'formula_unknown_variable')).toBe('q');
  });
  it('ignores other codes, valid analyses and missing positions', () => {
    expect(unknownName(err('formula_empty', 0), '', 'formula_unknown_variable')).toBeNull();
    expect(unknownName(err('formula_unknown_variable', 0), 'q', 'formula_unknown_function')).toBeNull();
    expect(unknownName({ ok: true }, 'z', 'formula_unknown_variable')).toBeNull();
    expect(unknownName(null, 'z', 'formula_unknown_variable')).toBeNull();
    expect(unknownName(err('formula_unknown_variable', null), 'q', 'formula_unknown_variable')).toBeNull();
  });
});

describe('suggestView', () => {
  it('uses example views and mode defaults', () => {
    expect(suggestView('mandelbrot', 'quadratic').center_x).toBe(-0.6);
    expect(suggestView('julia').center_x).toBe(0);
    expect(suggestView('mandelbrot', 'unknown').span).toBe(4);
  });
});

describe('diagnostics helpers', () => {
  const fns = FALLBACK_RESERVED.slice(0, 16);
  it('computes edit distance with transpositions', () => {
    expect(editDistance('sin', 'sin')).toBe(0);
    expect(editDistance('sni', 'sin')).toBe(1);
    expect(editDistance('cosh', 'cos')).toBe(1);
    expect(editDistance('', 'abc')).toBe(3);
  });
  it('suggests close names, aliases first', () => {
    expect(suggestNames('ln', fns)[0]).toBe('log');
    expect(suggestNames('sni', fns)).toContain('sin');
    expect(suggestNames('cso', fns)[0]).toBe('cos');
    expect(suggestNames('sqr', fns)).toContain('sqrt');
    expect(suggestNames('real', fns)[0]).toBe('re');
    expect(suggestNames('zz', ['z', 'c', 'pixel'])).toEqual(['z']);
    expect(suggestNames('xyzzy', fns)).toEqual([]);
    expect(suggestNames('sin', fns)).not.toContain('sin');
    expect(suggestNames('sinn', fns, 1)).toHaveLength(1);
  });
  it('replaces exactly the identifier at the error position', () => {
    expect(replaceIdentifierAt('sni(z) + c', 0, 'sni', 'sin')).toBe('sin(z) + c');
    expect(replaceIdentifierAt('z^2 + q', 6, 'q', 'c')).toBe('z^2 + c');
    expect(replaceIdentifierAt('z^2 + qq', 6, 'q', 'c')).toBeNull(); // would cut an identifier
    expect(replaceIdentifierAt('z^2 + q', 2, 'q', 'c')).toBeNull();
  });
  it('offers "*" for implicit multiplication', () => {
    expect(implicitMultiplicationFix('2z + c', 1)).toBe('2*z + c');
    expect(implicitMultiplicationFix('(z+1)(z-1)', 5)).toBe('(z+1)*(z-1)');
    expect(implicitMultiplicationFix('2 sin(z)', 2)).toBe('2* sin(z)');
    expect(implicitMultiplicationFix('z c', 2)).toBe('z* c');
    expect(implicitMultiplicationFix('z + $', 4)).toBeNull();
    expect(implicitMultiplicationFix('z +', 0)).toBeNull();
    expect(implicitMultiplicationFix('+ z', 2)).toBeNull();
  });
  it('labels engines', () => {
    expect(engineLabel('numba')).toBe('JIT');
    expect(engineLabel('numpy')).toBe('NumPy');
    expect(engineLabel(undefined)).toBeNull();
  });
});

describe('library helpers', () => {
  const ex = [
    { id: 'a', formula: 'exp(z) + c', name: ['Экспонента', 'Exponential'] as [string, string], family: 'exotic' },
    {
      id: 'b',
      formula: 'z^2 + c',
      name: ['Квадратичная', 'Quadratic'] as [string, string],
      family: 'classic',
      description: ['Множество', 'The set'] as [string, string]
    },
    { id: 'c', formula: 'z^3 + c', name: ['Кубическая', 'Cubic'] as [string, string], family: 'classic' },
    { id: 'd', formula: 'z', name: ['?', '?'] as [string, string], family: 'mystery' },
    { id: 'e', formula: 'z', name: ['!', '!'] as [string, string] }
  ];
  it('groups by family in a fixed order, unknown families last', () => {
    const g = groupExamples(ex);
    expect(g.map((x) => x.family)).toEqual(['classic', 'exotic', 'mystery', 'other']);
    expect(g[0].items.map((x) => x.id)).toEqual(['b', 'c']);
  });
  it('filters by name, formula and description in both languages', () => {
    expect(filterExamples(ex, '').length).toBe(5);
    expect(filterExamples(ex, 'EXP').map((x) => x.id)).toEqual(['a']);
    expect(filterExamples(ex, 'кубич').map((x) => x.id)).toEqual(['c']);
    expect(filterExamples(ex, 'the set').map((x) => x.id)).toEqual(['b']);
    expect(filterExamples(ex, 'z^').map((x) => x.id)).toEqual(['b', 'c']);
  });
  it('prefers a view supplied by the server', () => {
    expect(suggestView('mandelbrot', 'quadratic', { center_x: 1, center_y: 2, span: 3 })).toEqual({
      center_x: 1,
      center_y: 2,
      span: 3,
      rotation: 0
    });
    expect(suggestView('mandelbrot', 'quadratic', { center_x: 1, center_y: 2, span: -3 }).span).toBe(3.4);
  });
});
