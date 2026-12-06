import { describe, expect, it } from 'vitest';
import { TOPICS, topicById } from './content';
import { demoParams, invLogScale, logScale, orbitPath, precisionRatio, recursionStats, sci, zoomToward } from './math';

describe('learning content', () => {
  it('covers the required topics', () => {
    expect(TOPICS.map((t) => t.id)).toEqual([
      'intro',
      'selfsim',
      'complex',
      'recursion',
      'mandelbrot',
      'julia',
      'dimension',
      'boxcount',
      'numerics',
      'applications'
    ]);
  });
  it('every topic has both languages, formulas and at least one demo', () => {
    for (const t of TOPICS) {
      for (const pair of [t.title, t.summary, ...t.body]) {
        expect(pair[0].trim().length, t.id).toBeGreaterThan(0);
        expect(pair[1].trim().length, t.id).toBeGreaterThan(0);
        expect(pair[0]).not.toBe(pair[1]);
      }
      expect(t.body.length).toBeGreaterThanOrEqual(2);
      expect(t.formulas.length).toBeGreaterThan(0);
      expect(t.demos.length).toBeGreaterThan(0);
    }
  });
  it('falls back to the first topic', () => {
    expect(topicById('nope').id).toBe('intro');
    expect(topicById('julia').id).toBe('julia');
  });
});

describe('learning math', () => {
  it('zoomToward keeps the anchor fixed and divides the span', () => {
    const v = zoomToward({ center_x: 0, center_y: 0.2, span: 2.4 }, -1, -0.5, 2, 3);
    expect(v.span).toBeCloseTo(0.3);
    expect((v.center_x + 1) * 8).toBeCloseTo(1);
    expect((v.center_y + 0.5) * 8).toBeCloseTo(0.7);
  });
  it('orbitPath maps plane to screen with the imaginary axis up', () => {
    expect(
      orbitPath(
        [
          [0, 0],
          [1, 1]
        ],
        { center_x: 0, center_y: 0, span: 4 },
        400,
        400
      )
    ).toBe('M200.0 200.0 L300.0 100.0');
  });
  it('orbitPath clamps divergent points', () => {
    expect(
      orbitPath(
        [
          [0, 0],
          [1e300, -1e300]
        ],
        { center_x: 0, center_y: 0, span: 4 },
        100,
        100
      )
    ).not.toContain('e+');
  });
  it('recursion stats follow the exact formulas', () => {
    expect(recursionStats('sierpinski', 4)).toMatchObject({ pieces: 81, scale: 1 / 16 });
    expect(recursionStats('koch', 2).pieces).toBe(48);
    expect(recursionStats('koch', 3).measure).toBeCloseTo((4 / 3) ** 3);
    expect(recursionStats('carpet', 2).pieces).toBe(64);
  });
  it('log slider mapping round-trips', () => {
    expect(logScale(0, 4, 2000)).toBe(4);
    expect(logScale(1, 4, 2000)).toBe(2000);
    expect(logScale(invLogScale(250, 4, 2000), 4, 2000)).toBe(250);
  });
  it('precision ratio drops below the warning threshold at extreme zoom', () => {
    expect(precisionRatio({ center_x: -0.74, center_y: 0.13, span: 3.4e-4 }, 800)).toBeGreaterThan(64);
    expect(precisionRatio({ center_x: -0.74, center_y: 0.13, span: 3.4e-15 }, 800)).toBeLessThan(64);
  });
  it('formats numbers with superscript exponents', () => {
    expect(sci(100)).toBe('100');
    expect(sci(0.5)).toBe('0.5');
    expect(sci(3.4e-15, 2)).toBe('3.4·10⁻¹⁵');
  });
  it('demo params default to the quadratic map', () => {
    expect(demoParams({ fractal: 'julia' }).power).toBe(2);
  });
});
