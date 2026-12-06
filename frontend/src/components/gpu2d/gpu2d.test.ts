import { describe, expect, it } from 'vitest';
import type { ColorParams, FractalParams } from '../../api/types';
import { DEFAULT_COLOR, DEFAULT_PARAMS } from '../../lib/defaults';
import { buildUniforms, chooseEngine, effectivePower, gpuPrecisionOk, stripCount } from './engine';
import { COLOR_CASES, ESCAPE_CASES, GRID, LUT_SIZE } from './reference.fixture';
import { escapeAt, escapeGrid, lutIndex, pixelToPlane } from './reference';
import { shaderSources2d, UNIFORMS_2D } from './shader2d';

const P = (patch: Partial<FractalParams>): FractalParams => ({ ...DEFAULT_PARAMS, ...patch });
const C = (patch: Partial<ColorParams> = {}): ColorParams => ({ ...DEFAULT_COLOR, ...patch });

describe('float64 mirror of the GPU shader vs server reference', () => {
  for (const cs of ESCAPE_CASES) {
    const p = P({ ...(cs.params as unknown as Partial<FractalParams>), smooth: false });
    it(`escape iterations: ${p.fractal} ${JSON.stringify(cs.params)}`, () => {
      const got = escapeGrid(p, GRID.width, GRID.height);
      let same = 0;
      for (let k = 0; k < got.length; k++) if (got[k] === cs.iter[k]) same++;
      // identical formulas in float64: allow at most one boundary pixel to differ in the last bits
      expect(same).toBeGreaterThanOrEqual(got.length - 1);
    });
    it(`smooth count: ${p.fractal}`, () => {
      const ps = { ...p, smooth: true };
      let checked = 0;
      for (let j = 0; j < GRID.height; j++) {
        for (let i = 0; i < GRID.width; i++) {
          const ref = cs.mu[j * GRID.width + i];
          const [x, y] = pixelToPlane(ps, i, j, GRID.width, GRID.height);
          const r = escapeAt(ps, x, y);
          if (ref === null) continue;
          if (!r.escaped) continue;
          expect(Math.abs(r.mu - ref)).toBeLessThan(1e-3);
          checked++;
        }
      }
      expect(checked).toBeGreaterThan(20);
    });
  }

  it('colour index matches colorize.py for all colour modes', () => {
    for (const cc of COLOR_CASES) {
      cc.mu.forEach((mu, k) => {
        expect(lutIndex(mu, cc.max_iter, cc.color as unknown as ColorParams, LUT_SIZE)).toBe(cc.index[k]);
      });
    }
  });

  it('pixel centres, imaginary axis up, rotation', () => {
    const v = { center_x: 1, center_y: 2, span: 4, rotation: 0 };
    expect(pixelToPlane(v, 0, 0, 4, 2)).toEqual([1 - 1.5, 2 + 0.5]);
    const [x, y] = pixelToPlane({ ...v, rotation: 90 }, 3, 1, 4, 2); // u = 1.5, v = -0.5 -> (0.5, 1.5)
    expect(x).toBeCloseTo(1 + 0.5, 12);
    expect(y).toBeCloseTo(2 + 1.5, 12);
  });
});

describe('engine choice', () => {
  const caps = { webgl: true };
  it('auto uses the GPU for supported families at normal zoom', () => {
    expect(chooseEngine('auto', P({}), C(), 1280, caps)).toEqual({ engine: 'gpu' });
    for (const f of ['julia', 'burningship', 'multibrot', 'multijulia', 'tricorn', 'phoenix'] as const) {
      expect(chooseEngine('auto', P({ fractal: f }), C(), 1280, caps).engine).toBe('gpu');
    }
  });
  it('falls back to the CPU with a reason', () => {
    expect(chooseEngine('cpu', P({}), C(), 1280, caps)).toEqual({ engine: 'cpu', reason: 'mode' });
    expect(chooseEngine('auto', P({ fractal: 'newton' }), C(), 1280, caps).reason).toBe('family');
    expect(chooseEngine('auto', P({ fractal: 'formula' }), C(), 1280, caps).reason).toBe('family');
    expect(chooseEngine('auto', P({}), C({ color_mode: 'histogram' }), 1280, caps).reason).toBe('histogram');
    expect(chooseEngine('auto', P({}), C(), 1280, { webgl: false }).reason).toBe('nowebgl');
    expect(chooseEngine('gpu', P({}), C(), 1280, { webgl: true, failed: true }).reason).toBe('failed');
    expect(chooseEngine('auto', P({ center_x_hp: '-0.75', center_y_hp: '0.1' }), C(), 1280, caps).reason).toBe('deep');
  });
  it('float32 precision threshold: auto -> CPU, forced GPU -> warning', () => {
    const deep = P({ center_x: -0.743643887, center_y: 0.131825904, span: 1e-4 });
    expect(gpuPrecisionOk(deep, 1280)).toBe(false); // 7.8e-8 / 0.76 ~ 1e-7
    expect(chooseEngine('auto', deep, C(), 1280, caps)).toEqual({ engine: 'cpu', reason: 'precision' });
    expect(chooseEngine('gpu', deep, C(), 1280, caps)).toEqual({ engine: 'gpu', lowPrecision: true });
    expect(gpuPrecisionOk(P({ span: 1e-2 }), 1280)).toBe(true);
  });
  it('effective power follows compute.py (quadratic families use 2)', () => {
    expect(effectivePower(P({ fractal: 'mandelbrot', power: 5 }))).toEqual({ power: 2, ipow: 2 });
    expect(effectivePower(P({ fractal: 'multibrot', power: 5 }))).toEqual({ power: 5, ipow: 5 });
    expect(effectivePower(P({ fractal: 'multijulia', power: 2.5 }))).toEqual({ power: 2.5, ipow: 0 });
  });
  it('uniforms carry the viewport convention', () => {
    const u = buildUniforms(P({ span: 3.2, rotation: 90 }), C({ color_mode: 'log' }), 640, 400, 2, 2048);
    expect(u.uPix).toEqual({ type: '1f', value: 3.2 / 1280 });
    expect(u.uSS.value).toBe(2);
    expect(u.uColorMode.value).toBe(2);
    expect((u.uRot.value as number[])[0]).toBeCloseTo(0, 12);
    expect(buildUniforms(P({}), C(), 640, 400, 3, 2048, 1).uSS.value).toBe(1);
  });
  it('splits heavy frames into strips', () => {
    expect(stripCount(1280, 800, 250, 1)).toBe(2);
    expect(stripCount(1280, 800, 20000, 1)).toBeGreaterThan(100);
    expect(stripCount(100, 100, 100, 1)).toBe(1);
  });
  it('shader declares every uniform for both APIs', () => {
    for (const api of ['webgl2', 'webgl1'] as const) {
      const src = shaderSources2d(api).fragment;
      for (const u of UNIFORMS_2D) expect(src).toContain(` ${u};`);
    }
    expect(shaderSources2d('webgl2').fragment.startsWith('#version 300 es')).toBe(true);
  });
});
