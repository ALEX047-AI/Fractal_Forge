import type { Keyframe } from '../../api/types';
import { DEFAULT_COLOR, DEFAULT_PARAMS } from '../../lib/defaults';
import {
  EASING_FN,
  duplicateTimes,
  easingPath,
  formatTime,
  formatTimecode,
  frameCount,
  frameIndex,
  hasTimeConflict,
  insertKeyframe,
  moveKeyframe,
  quantize,
  removeKeyframe,
  replaceKeyframeAt,
  rulerLabel,
  rulerTicks,
  sortKeyframes,
  spanAt,
  thumbnailTimes,
  zoomDive
} from './timelineMath';

const kf = (time: number, span = 3.4, easing: Keyframe['easing'] = 'ease-in-out'): Keyframe => ({
  time,
  params: { span },
  color: {},
  easing
});

describe('keyframe list editing', () => {
  it('sorts by time without mutating', () => {
    const src = [kf(2), kf(0), kf(1)];
    expect(sortKeyframes(src).map((k) => k.time)).toEqual([0, 1, 2]);
    expect(src[0].time).toBe(2);
  });

  it('inserts snapped to the frame grid and keeps order', () => {
    const r = insertKeyframe([kf(0), kf(2)], kf(1.013), 24);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.keyframes.map((k) => k.time)).toEqual([0, 1, 2]);
      expect(r.index).toBe(1);
    }
  });

  it('refuses a keyframe on an occupied frame (equal times are rejected by the backend)', () => {
    const r = insertKeyframe([kf(0), kf(1)], kf(1.01), 24);
    expect(r).toEqual({ ok: false, reason: 'conflict', index: 1 });
    expect(hasTimeConflict([kf(0), kf(1)], 1 + 1 / 60, 24)).toBe(true);
    expect(hasTimeConflict([kf(0), kf(1)], 1 + 1 / 24, 24)).toBe(false);
  });

  it('enforces the 64-keyframe and 600 s limits', () => {
    const many = Array.from({ length: 64 }, (_, i) => kf(i));
    expect(insertKeyframe(many, kf(100), 24)).toMatchObject({ ok: false, reason: 'limit' });
    expect(insertKeyframe([], kf(601), 24)).toMatchObject({ ok: false, reason: 'range' });
  });

  it('replaces the keyframe on the same frame', () => {
    const r = replaceKeyframeAt([kf(0), kf(1, 3.4)], kf(1.004, 0.1), 24);
    expect(r.keyframes).toHaveLength(2);
    expect(r.keyframes[1].params.span).toBe(0.1);
    expect(r.index).toBe(1);
  });

  it('moves a keyframe, re-sorts and reports its new index', () => {
    const r = moveKeyframe([kf(0), kf(1), kf(2)], 0, 1.5, 10);
    expect(r.moved).toBe(true);
    expect(r.keyframes.map((k) => k.time)).toEqual([1, 1.5, 2]);
    expect(r.index).toBe(1);
  });

  it('does not move onto an occupied frame and clamps to the range', () => {
    const src = [kf(0), kf(1), kf(2)];
    const blocked = moveKeyframe(src, 0, 1.02, 10);
    expect(blocked.moved).toBe(false);
    expect(blocked.keyframes).toBe(src);
    const clamped = moveKeyframe(src, 2, 99, 10, 5);
    expect(clamped.keyframes[2].time).toBe(5);
    const negative = moveKeyframe([kf(1)], 0, -3, 10);
    expect(negative.keyframes[0].time).toBe(0);
  });

  it('removes and detects duplicates', () => {
    expect(removeKeyframe([kf(0), kf(1)], 0).map((k) => k.time)).toEqual([1]);
    expect(duplicateTimes([kf(0), kf(1), kf(1.0000001)])).toEqual([1]);
    expect(duplicateTimes([kf(0), kf(1)])).toEqual([]);
  });

  it('zoom dive keeps the centre and divides the span by 1000', () => {
    const p = { ...DEFAULT_PARAMS, center_x: -0.743, center_y: 0.131, span: 3 };
    const [a, b] = zoomDive(p, DEFAULT_COLOR, 5.958);
    expect(a.time).toBe(0);
    expect(b.time).toBe(5.958);
    expect(b.params.center_x).toBe(-0.743);
    expect(b.params.center_y).toBe(0.131);
    expect(b.params.span).toBeCloseTo(0.003, 12);
    expect(a.params.span).toBe(3);
  });
});

describe('time grid & formatting', () => {
  it('quantises to frames and counts frames like the exporter', () => {
    expect(quantize(1.02, 24)).toBe(1);
    expect(quantize(1.03, 24)).toBe(+(25 / 24).toFixed(6));
    expect(frameCount(6, 24)).toBe(144);
    expect(frameCount(0.01, 24)).toBe(1);
    expect(frameIndex(1, 24)).toBe(24);
    expect(frameIndex(23 / 24, 24)).toBe(23);
  });

  it('formats time and timecode', () => {
    expect(formatTime(0)).toBe('0:00.00');
    expect(formatTime(65.5, 3)).toBe('1:05.500');
    expect(formatTime(3725.25)).toBe('1:02:05.25');
    expect(formatTime(59.999, 2)).toBe('1:00.00');
    expect(formatTimecode(1.5, 24)).toBe('0:01:12');
    expect(formatTimecode(61, 30)).toBe('1:01:00');
    expect(rulerLabel(1.5)).toBe('1.5s');
    expect(rulerLabel(90)).toBe('1:30');
  });

  it('chooses ruler ticks with readable spacing', () => {
    const r = rulerTicks(6, 600);
    expect(r.major).toBe(1);
    expect(r.ticks.filter((x) => x.major).map((x) => x.t)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const long = rulerTicks(600, 600);
    expect(long.major * (600 / 600)).toBeGreaterThanOrEqual(64);
    const short = rulerTicks(0.5, 800);
    expect(short.major).toBeLessThanOrEqual(0.1);
  });

  it('spreads thumbnails over the exported frames', () => {
    const ts = thumbnailTimes(6, 24, 4);
    expect(ts[0]).toBe(0);
    expect(ts[3]).toBe(quantize(143 / 24, 24));
    expect(ts).toHaveLength(4);
  });
});

describe('interpolation mirrors the backend', () => {
  it('easing functions', () => {
    expect(EASING_FN.linear(0.3)).toBeCloseTo(0.3);
    expect(EASING_FN['ease-in'](0.5)).toBeCloseTo(0.25);
    expect(EASING_FN['ease-out'](0.5)).toBeCloseTo(0.75);
    expect(EASING_FN['ease-in-out'](0.5)).toBeCloseTo(0.5);
    expect(EASING_FN['ease-in-out'](0.25)).toBeCloseTo(0.15625);
    expect(EASING_FN.hold(0.99)).toBe(0);
  });

  it('span is interpolated geometrically using the destination easing', () => {
    const kfs = [kf(0, 1), kf(2, 1e-3, 'linear')];
    expect(spanAt(kfs, 1)).toBeCloseTo(Math.sqrt(1e-3), 12);
    expect(spanAt(kfs, -1)).toBe(1);
    expect(spanAt(kfs, 5)).toBe(1e-3);
    expect(spanAt([kf(0, 1), kf(2, 1e-2, 'hold')], 1.9)).toBe(1);
    expect(spanAt([], 1)).toBeNull();
  });

  it('draws easing curves from (0,h) to (w,0)', () => {
    const d = easingPath('linear', 10, 10, 2);
    expect(d).toBe('M0.00,10.00 L5.00,5.00 L10.00,0.00');
    const hold = easingPath('hold', 10, 10, 2);
    expect(hold.endsWith('L10.00,10.00 L10.00,0.00')).toBe(true);
  });
});
