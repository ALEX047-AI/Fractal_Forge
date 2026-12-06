import { describe, expect, it } from 'vitest';
import {
  addFloat,
  diffToNumber,
  floatToDec,
  floatToFixed,
  formatDec,
  hpDigits,
  isHp,
  parseDec,
  roundDec
} from './hpdec';
import {
  centerToScreen,
  DEEP_MIN_SPAN,
  hasHp,
  MIN_SPAN,
  minSpanFor,
  panBy,
  reconcileHp,
  screenToPlaneHp,
  zoomAt,
  zoomExponent
} from './view';

describe('BigInt decimal helpers', () => {
  it('parses and formats exactly', () => {
    expect(formatDec(parseDec('-0.7436438870371587047521915061147745', 40), 40)).toBe(
      '-0.7436438870371587047521915061147745'
    );
    expect(formatDec(parseDec('1.5e-3', 10), 10)).toBe('0.0015');
    expect(formatDec(parseDec('.25', 5), 5)).toBe('0.25');
    expect(formatDec(parseDec('-0', 5), 5)).toBe('0');
    expect(formatDec(parseDec('12', 3), 3)).toBe('12');
    expect(roundDec('0.123456789', 4)).toBe('0.1235');
    expect(roundDec('-0.123449', 4)).toBe('-0.1234');
    expect(() => parseDec('1,5', 5)).toThrow();
    expect(isHp('1e-5')).toBe(true);
    expect(isHp('abc')).toBe(false);
    expect(isHp(undefined)).toBe(false);
  });

  it('converts floats exactly', () => {
    expect(floatToDec(0.1, 60)).toBe('0.1000000000000000055511151231257827021181583404541015625');
    expect(floatToDec(-2.5, 3)).toBe('-2.5');
    expect(Number(floatToDec(1e-300, 320))).toBe(1e-300);
    expect(Number(floatToDec(5e-324, 400))).toBe(5e-324); // subnormal
    expect(floatToDec(2 ** 60, 0)).toBe('1152921504606846976');
  });

  it('adds float offsets without losing digits', () => {
    const c = '-1.7400000000000000000000000000000000000000000000001';
    const r = addFloat(c, 3e-50, 60);
    expect(r).toBe(formatDec(parseDec(c, 60) + floatToFixed(3e-50, 60), 60));
    expect(diffToNumber(r, c, 60)).toBe(3e-50);
    expect(hpDigits(1e-30)).toBeGreaterThanOrEqual(54);
  });
});

describe('deep view math', () => {
  const W = 1280;
  const H = 800;

  it('zoomAt keeps the point under the cursor exactly (deep, decimal centre)', () => {
    let v = {
      center_x: -0.743643887037158,
      center_y: 0.131825904205312,
      span: 1e-12,
      rotation: 0,
      center_x_hp: '-0.7436438870371587047521915061147745',
      center_y_hp: '0.1318259042053119704931320563851393'
    };
    const cursor = [913.25, 177.5] as const;
    const target = screenToPlaneHp(v, cursor[0], cursor[1], W, H);
    for (let i = 0; i < 60; i++) {
      v = zoomAt(v, 2, cursor[0], cursor[1], W, H, DEEP_MIN_SPAN);
      const now = screenToPlaneHp(v, cursor[0], cursor[1], W, H);
      // same plane point (differences only below 1e-6 of a pixel at the current depth)
      const d = hpDigits(v.span);
      expect(Math.abs(diffToNumber(now.x, target.x, d + 10))).toBeLessThan((v.span / W) * 1e-6);
      expect(Math.abs(diffToNumber(now.y, target.y, d + 10))).toBeLessThan((v.span / W) * 1e-6);
    }
    expect(v.span).toBeCloseTo(1e-12 / 2 ** 60, 40);
    expect(hasHp(v)).toBe(true);
    expect(v.center_x).toBe(Number(v.center_x_hp));
  });

  it('rotation is respected in the deep path', () => {
    let v = { center_x: 0, center_y: 1, span: 1e-20, rotation: 33, center_x_hp: '0', center_y_hp: '1' };
    const target = screenToPlaneHp(v, 100, 700, W, H);
    v = zoomAt(v, 8, 100, 700, W, H, DEEP_MIN_SPAN);
    const now = screenToPlaneHp(v, 100, 700, W, H);
    expect(Math.abs(diffToNumber(now.x, target.x, 60))).toBeLessThan((1e-20 / W) * 1e-6);
    expect(Math.abs(diffToNumber(now.y, target.y, 60))).toBeLessThan((1e-20 / W) * 1e-6);
  });

  it('enters the decimal mode below HP_SPAN and leaves it when zooming out', () => {
    let v: {
      center_x: number;
      center_y: number;
      span: number;
      rotation: number;
      center_x_hp?: string | null;
      center_y_hp?: string | null;
    } = { center_x: -0.75, center_y: 0.1, span: 1e-8, rotation: 0 };
    v = zoomAt(v, 100, W / 2 + 10, H / 2, W, H, DEEP_MIN_SPAN);
    expect(hasHp(v)).toBe(true);
    v = zoomAt(v, 1 / 1e6, W / 2, H / 2, W, H, DEEP_MIN_SPAN);
    expect(v.center_x_hp).toBeNull();
    expect(v.span).toBeCloseTo(1e-4, 15);
  });

  it('pan in the deep range moves the decimal centre by exactly dx pixels', () => {
    const v = { center_x: 0, center_y: 1, span: 1.28e-40, rotation: 0, center_x_hp: '0', center_y_hp: '1' };
    const p = panBy(v, -10, 0, W); // drag left -> centre moves right by 10 px
    expect(diffToNumber(p.center_x_hp, '0', 80)).toBe(1e-42);
    expect(p.center_y_hp).toBe('1');
    expect(centerToScreen(p, v, W, H).px).toBeCloseTo(W / 2 - 10, 9);
  });

  it('float path and clamps are unchanged for shallow views and non-deep families', () => {
    const v = { center_x: -0.6, center_y: 0, span: 3.4 };
    const z = zoomAt(v, 2, W / 2, H / 2, W, H);
    expect(z).toEqual({ center_x: -0.6, center_y: 0, span: 1.7 });
    expect(zoomAt({ ...v, span: 2e-13 }, 10, 0, 0, W, H).span).toBe(MIN_SPAN);
    expect(minSpanFor('mandelbrot')).toBe(DEEP_MIN_SPAN);
    expect(minSpanFor('burningship')).toBe(MIN_SPAN);
    expect(zoomExponent(3.4e-30)).toBeCloseTo(30, 12);
  });

  it('reconcileHp drops stale decimal centres', () => {
    const good = {
      center_x: Number('0.5000000000000000000001'),
      center_y: 1,
      center_x_hp: '0.5000000000000000000001',
      center_y_hp: '1'
    };
    expect(reconcileHp(good)).toBe(good);
    const stale = { ...good, center_x: 0.25 };
    expect(reconcileHp(stale).center_x_hp).toBeNull();
    const plain = { center_x: 1, center_y: 2 };
    expect(reconcileHp(plain)).toBe(plain);
  });
});
