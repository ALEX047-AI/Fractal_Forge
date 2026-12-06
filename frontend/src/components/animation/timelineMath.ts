/**
 * Pure timeline logic for the Animation Studio (no React, unit-tested).
 *
 * Interpolation mirrors backend/animation/timeline.py: the easing of the
 * *destination* keyframe shapes the segment arriving at it; `span`
 * (zoom) is interpolated geometrically so a zoom has constant perceived speed.
 */
import type { ColorParams, Easing, FractalParams, Keyframe } from '../../api/types';

export const EASINGS: Easing[] = ['linear', 'ease-in', 'ease-out', 'ease-in-out', 'hold'];
export const MAX_KEYFRAMES = 64;
export const MAX_TIME = 600;

export const EASING_FN: Record<Easing, (t: number) => number> = {
  linear: (t) => t,
  'ease-in': (t) => t * t,
  'ease-out': (t) => 1 - (1 - t) * (1 - t),
  'ease-in-out': (t) => t * t * (3 - 2 * t),
  hold: () => 0
};

/** Round a time to 1 µs so float noise never produces "almost equal" times. */
export const cleanTime = (t: number) => Math.round(t * 1e6) / 1e6;

export function sortKeyframes(kfs: Keyframe[]): Keyframe[] {
  return [...kfs].sort((a, b) => a.time - b.time);
}

/** Snap a time to the frame grid of `fps`. */
export function quantize(time: number, fps: number): number {
  if (!(fps > 0)) return cleanTime(time);
  return cleanTime(Math.round(time * fps) / fps);
}

/** Frame index at a time (floor, like the exporter's i / fps grid). */
export function frameIndex(time: number, fps: number): number {
  return Math.max(0, Math.floor(time * fps + 1e-6));
}

export function frameCount(duration: number, fps: number): number {
  return Math.max(1, Math.round(duration * fps));
}

/** Two keyframes collide when they fall on the same frame (the backend rejects equal times). */
export function sameFrame(a: number, b: number, fps: number): boolean {
  return Math.abs(a - b) < 0.5 / Math.max(1, fps);
}

export function hasTimeConflict(kfs: Keyframe[], time: number, fps: number, ignoreIndex = -1): boolean {
  return kfs.some((k, i) => i !== ignoreIndex && sameFrame(k.time, time, fps));
}

export function duplicateTimes(kfs: Keyframe[]): number[] {
  const seen = new Set<number>();
  const dup = new Set<number>();
  for (const k of kfs) {
    const t = cleanTime(k.time);
    if (seen.has(t)) dup.add(t);
    seen.add(t);
  }
  return [...dup];
}

export type InsertResult =
  | { ok: true; keyframes: Keyframe[]; index: number }
  | { ok: false; reason: 'conflict' | 'limit' | 'range'; index: number };

/** Insert a keyframe (time snapped to the frame grid); refuses a second keyframe on the same frame. */
export function insertKeyframe(kfs: Keyframe[], kf: Keyframe, fps: number): InsertResult {
  const time = quantize(kf.time, fps);
  if (!(time >= 0 && time <= MAX_TIME)) return { ok: false, reason: 'range', index: -1 };
  const existing = kfs.findIndex((k) => sameFrame(k.time, time, fps));
  if (existing >= 0) return { ok: false, reason: 'conflict', index: existing };
  if (kfs.length >= MAX_KEYFRAMES) return { ok: false, reason: 'limit', index: -1 };
  const next = sortKeyframes([...kfs, { ...kf, time }]);
  return { ok: true, keyframes: next, index: next.findIndex((k) => k.time === time) };
}

/** Replace the keyframe that sits on the same frame as `kf`. */
export function replaceKeyframeAt(
  kfs: Keyframe[],
  kf: Keyframe,
  fps: number
): { keyframes: Keyframe[]; index: number } {
  const time = quantize(kf.time, fps);
  const rest = kfs.filter((k) => !sameFrame(k.time, time, fps));
  const next = sortKeyframes([...rest, { ...kf, time }]);
  return { keyframes: next, index: next.findIndex((k) => k.time === time) };
}

/**
 * Move keyframe `index` to `time` (snapped, clamped to [0, maxTime]). If the
 * target frame is taken the keyframe stays where it is. Returns the new index
 * of the moved keyframe in the re-sorted list.
 */
export function moveKeyframe(
  kfs: Keyframe[],
  index: number,
  time: number,
  fps: number,
  maxTime = MAX_TIME
): { keyframes: Keyframe[]; index: number; moved: boolean } {
  if (index < 0 || index >= kfs.length) return { keyframes: kfs, index, moved: false };
  const target = Math.min(quantize(Math.max(0, Math.min(maxTime, time)), fps), cleanTime(maxTime));
  if (target === kfs[index].time) return { keyframes: kfs, index, moved: false };
  if (hasTimeConflict(kfs, target, fps, index)) return { keyframes: kfs, index, moved: false };
  const moving = { ...kfs[index], time: target };
  const next = sortKeyframes(kfs.map((k, i) => (i === index ? moving : k)));
  return { keyframes: next, index: next.indexOf(moving), moved: true };
}

export function removeKeyframe(kfs: Keyframe[], index: number): Keyframe[] {
  return kfs.filter((_, i) => i !== index);
}

/** Zoom dive: current view at t = 0 and the same centre at span / factor at t = end. */
export function zoomDive(params: FractalParams, color: ColorParams, end: number, factor = 1000): Keyframe[] {
  return [
    { time: 0, params: { ...params }, color: { ...color }, easing: 'linear' },
    {
      time: cleanTime(end),
      params: { ...params, span: params.span / factor },
      color: { ...color },
      easing: 'ease-in-out'
    }
  ];
}

// ------------------------------------------------------------------ time formatting & ruler

/** m:ss.mmm (or h:mm:ss.mmm). */
export function formatTime(t: number, digits = 2): string {
  const neg = t < 0;
  const x = Math.abs(t);
  const scale = 10 ** digits;
  const total = Math.round(x * scale) / scale;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total - h * 3600 - m * 60;
  const sec = s.toFixed(digits).padStart(digits > 0 ? 3 + digits : 2, '0');
  const body = h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
  return neg ? `-${body}` : body;
}

/** SMPTE-like timecode m:ss:ff for a given fps. */
export function formatTimecode(t: number, fps: number): string {
  const f = frameIndex(t, fps);
  const secs = Math.floor(f / fps);
  const ff = f - secs * fps;
  const m = Math.floor(secs / 60);
  const s = secs - m * 60;
  return `${m}:${String(s).padStart(2, '0')}:${String(ff).padStart(fps > 99 ? 3 : 2, '0')}`;
}

/** Ruler label: compact seconds (e.g. "0s", "1.5s", "1:30"). */
export function rulerLabel(t: number): string {
  if (t >= 60) {
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${m}:${String(Math.round(s * 10) / 10).padStart(2, '0')}`;
  }
  return `${+t.toFixed(2)}s`;
}

const NICE = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300];

/** Major/minor tick spacing so that major labels are at least `minPx` apart. */
export function rulerTicks(
  range: number,
  widthPx: number,
  minPx = 64
): { major: number; minor: number; ticks: { t: number; major: boolean }[] } {
  const pxPerSec = widthPx / Math.max(range, 1e-6);
  const major = NICE.find((s) => s * pxPerSec >= minPx) ?? NICE[NICE.length - 1];
  const minor = major / (major === 2 || major === 0.2 ? 4 : 5);
  const ticks: { t: number; major: boolean }[] = [];
  const n = Math.floor(range / minor + 1e-6);
  for (let i = 0; i <= n && i < 2000; i += 1) {
    const t = cleanTime(i * minor);
    ticks.push({ t, major: Math.abs(t / major - Math.round(t / major)) < 1e-6 });
  }
  return { major, minor, ticks };
}

// ------------------------------------------------------------------ client-side interpolation (zoom curve only)

/** span at time t using the backend's rules (geometric interpolation, destination easing). */
export function spanAt(kfs: Keyframe[], time: number): number | null {
  const s = sortKeyframes(kfs).filter((k) => typeof k.params.span === 'number' && k.params.span > 0);
  if (!s.length) return null;
  if (time <= s[0].time) return s[0].params.span as number;
  const last = s[s.length - 1];
  if (time >= last.time) return last.params.span as number;
  for (let i = 0; i < s.length - 1; i += 1) {
    const a = s[i];
    const b = s[i + 1];
    if (time >= a.time && time <= b.time) {
      const u = (time - a.time) / (b.time - a.time);
      const e = EASING_FN[b.easing](u);
      const la = Math.log(a.params.span as number);
      const lb = Math.log(b.params.span as number);
      return Math.exp(la + (lb - la) * e);
    }
  }
  return last.params.span as number;
}

/** SVG path of an easing curve in a w×h box (y up). */
export function easingPath(easing: Easing, w: number, h: number, samples = 24): string {
  const fn = EASING_FN[easing];
  const pts: string[] = [];
  for (let i = 0; i <= samples; i += 1) {
    const x = i / samples;
    // `hold` jumps at the end of the segment
    const y = easing === 'hold' ? (i === samples ? 1 : 0) : fn(x);
    pts.push(`${(x * w).toFixed(2)},${(h - y * h).toFixed(2)}`);
  }
  if (easing === 'hold') pts.splice(pts.length - 1, 0, `${w.toFixed(2)},${h.toFixed(2)}`);
  return `M${pts.join(' L')}`;
}

/** Times of evenly spaced thumbnails across the animation. */
export function thumbnailTimes(duration: number, fps: number, count: number): number[] {
  const n = Math.max(2, count);
  const lastFrame = (frameCount(duration, fps) - 1) / fps;
  return Array.from({ length: n }, (_, i) => quantize((lastFrame * i) / (n - 1), fps));
}
