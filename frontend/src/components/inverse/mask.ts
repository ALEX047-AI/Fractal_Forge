/**
 * Pure mask-editing logic for Inverse Fractal Design (no DOM, unit-tested).
 *
 * A mask is a square N×N Uint8Array in row-major order, row 0 = top of the
 * viewport (imaginary axis up, the same convention as /api/render); 1 = inside.
 */

export type LayerId = 'target' | 'roi' | 'protected';
export const LAYERS: LayerId[] = ['target', 'roi', 'protected'];

export interface Layers {
  size: number;
  target: Uint8Array;
  roi: Uint8Array;
  protected: Uint8Array;
}

export function emptyMask(size: number): Uint8Array {
  return new Uint8Array(size * size);
}

export function emptyLayers(size: number): Layers {
  return { size, target: emptyMask(size), roi: emptyMask(size), protected: emptyMask(size) };
}

export function cloneLayers(l: Layers): Layers {
  return { size: l.size, target: l.target.slice(), roi: l.roi.slice(), protected: l.protected.slice() };
}

export function countInside(m: Uint8Array): number {
  let n = 0;
  for (let i = 0; i < m.length; i++) n += m[i] ? 1 : 0;
  return n;
}

export function coverage(m: Uint8Array): number {
  return m.length ? countInside(m) / m.length : 0;
}

export function masksEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (!a[i] !== !b[i]) return false;
  return true;
}

// ------------------------------------------------------------------ rasterisation

/** Stamp a filled disc of the given radius (in mask pixels) centred at (cx, cy). Returns changed pixel count. */
export function stampDisc(m: Uint8Array, size: number, cx: number, cy: number, radius: number, value: 0 | 1): number {
  const r = Math.max(0.5, radius);
  const r2 = r * r;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(size - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(size - 1, Math.ceil(cy + r));
  let changed = 0;
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx + dy * dy <= r2) {
        const i = y * size + x;
        if (m[i] !== value) {
          m[i] = value;
          changed++;
        }
      }
    }
  }
  return changed;
}

/** Stamp discs along the segment (x0,y0)→(x1,y1) with spacing ≤ radius/2 so strokes have no gaps. */
export function strokeLine(m: Uint8Array, size: number, x0: number, y0: number, x1: number, y1: number, radius: number, value: 0 | 1): number {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const stepLen = Math.max(0.35, radius / 2);
  const steps = Math.max(1, Math.ceil(dist / stepLen));
  let changed = 0;
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    changed += stampDisc(m, size, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, radius, value);
  }
  return changed;
}

/** Fill the axis-aligned rectangle spanned by two corner pixels (inclusive, clamped). */
export function fillRect(m: Uint8Array, size: number, ax: number, ay: number, bx: number, by: number, value: 0 | 1): number {
  const x0 = Math.max(0, Math.min(ax, bx) | 0);
  const x1 = Math.min(size - 1, Math.max(ax, bx) | 0);
  const y0 = Math.max(0, Math.min(ay, by) | 0);
  const y1 = Math.min(size - 1, Math.max(ay, by) | 0);
  let changed = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * size + x;
      if (m[i] !== value) {
        m[i] = value;
        changed++;
      }
    }
  }
  return changed;
}

/** 4-connected flood fill starting at (x, y): sets the connected region of equal value to `value`. */
export function floodFill(m: Uint8Array, size: number, x: number, y: number, value: 0 | 1): number {
  x |= 0;
  y |= 0;
  if (x < 0 || y < 0 || x >= size || y >= size) return 0;
  const from = m[y * size + x] ? 1 : 0;
  if (from === value) return 0;
  const stack: number[] = [y * size + x];
  let changed = 0;
  while (stack.length) {
    const i = stack.pop() as number;
    if ((m[i] ? 1 : 0) !== from) continue;
    m[i] = value;
    changed++;
    const px = i % size;
    const py = (i - px) / size;
    if (px > 0) stack.push(i - 1);
    if (px < size - 1) stack.push(i + 1);
    if (py > 0) stack.push(i - size);
    if (py < size - 1) stack.push(i + size);
  }
  return changed;
}

export function invertMask(m: Uint8Array): void {
  for (let i = 0; i < m.length; i++) m[i] = m[i] ? 0 : 1;
}

/** Nearest-neighbour resample of a square mask to a new side length. */
export function resample(m: Uint8Array, from: number, to: number): Uint8Array {
  if (from === to) return m.slice();
  const out = new Uint8Array(to * to);
  for (let y = 0; y < to; y++) {
    const sy = Math.min(from - 1, Math.floor(((y + 0.5) * from) / to));
    for (let x = 0; x < to; x++) {
      const sx = Math.min(from - 1, Math.floor(((x + 0.5) * from) / to));
      out[y * to + x] = m[sy * from + sx] ? 1 : 0;
    }
  }
  return out;
}

export function resampleLayers(l: Layers, to: number): Layers {
  return { size: to, target: resample(l.target, l.size, to), roi: resample(l.roi, l.size, to), protected: resample(l.protected, l.size, to) };
}

// ------------------------------------------------------------------ encode / decode (RGBA)

/** Greyscale RGBA pixels: white (255) = inside, black = outside, opaque. */
export function maskToRgba(m: Uint8Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(m.length * 4);
  for (let i = 0; i < m.length; i++) {
    const v = m[i] ? 255 : 0;
    const o = i * 4;
    out[o] = v;
    out[o + 1] = v;
    out[o + 2] = v;
    out[o + 3] = 255;
  }
  return out;
}

/**
 * Decode RGBA pixels into a mask using the contract rule (luma > 127 = inside).
 * Transparent pixels count as outside.
 */
export function rgbaToMask(data: ArrayLike<number>, threshold = 127): Uint8Array {
  const n = Math.floor(data.length / 4);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const a = data[o + 3];
    const luma = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    out[i] = a > 127 && luma > threshold ? 1 : 0;
  }
  return out;
}

// ------------------------------------------------------------------ overlay compositing

export interface CompositeOptions {
  /** opacity of the target layer overlay, 0..1 */
  opacity: number;
  /** original (source) mask drawn as a faint underlay */
  source?: Uint8Array | null;
  showSource?: boolean;
  /** draw an opaque black background (when the colour render is hidden) */
  solid?: boolean;
}

const TARGET_RGB = [255, 255, 255];
const SOURCE_RGB = [139, 92, 246]; // violet accent
const ROI_RGB = [34, 211, 238]; // cyan
const PROT_RGB = [245, 158, 11]; // amber

/** Composite the editor overlay as RGBA (straight alpha) for an N×N canvas. */
export function compositeRgba(l: Layers, o: CompositeOptions): Uint8ClampedArray {
  const n = l.size * l.size;
  const out = new Uint8ClampedArray(n * 4);
  const op = Math.max(0, Math.min(1, o.opacity));
  for (let i = 0; i < n; i++) {
    let r = 0;
    let g = 0;
    let b = 0;
    let a = o.solid ? 1 : 0;
    const blend = (rgb: number[], alpha: number) => {
      // "over" compositing, straight alpha
      const na = alpha + a * (1 - alpha);
      if (na <= 0) return;
      r = (rgb[0] * alpha + r * a * (1 - alpha)) / na;
      g = (rgb[1] * alpha + g * a * (1 - alpha)) / na;
      b = (rgb[2] * alpha + b * a * (1 - alpha)) / na;
      a = na;
    };
    if (o.showSource && o.source && o.source[i]) blend(SOURCE_RGB, 0.35);
    if (l.target[i]) blend(TARGET_RGB, op);
    if (l.roi[i]) blend(ROI_RGB, 0.28);
    if (l.protected[i]) blend(PROT_RGB, 0.4);
    const p = i * 4;
    out[p] = r;
    out[p + 1] = g;
    out[p + 2] = b;
    out[p + 3] = Math.round(a * 255);
  }
  return out;
}

// ------------------------------------------------------------------ undo / redo

/**
 * Bounded undo/redo history of layer snapshots. `push` records the state *before* an
 * edit; `undo(current)` returns the previous state and stores `current` for redo.
 */
export class UndoStack {
  private past: Layers[] = [];
  private future: Layers[] = [];
  constructor(public readonly limit = 60) {}

  push(before: Layers): void {
    this.past.push(cloneLayers(before));
    if (this.past.length > this.limit) this.past.splice(0, this.past.length - this.limit);
    this.future = [];
  }

  undo(current: Layers): Layers | null {
    const prev = this.past.pop();
    if (!prev) return null;
    this.future.push(cloneLayers(current));
    return prev;
  }

  redo(current: Layers): Layers | null {
    const next = this.future.pop();
    if (!next) return null;
    this.past.push(cloneLayers(current));
    return next;
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }
  get canRedo(): boolean {
    return this.future.length > 0;
  }
  get depth(): number {
    return this.past.length;
  }
}

// ------------------------------------------------------------------ pointer mapping

/** Map a pointer position inside a displayed element (CSS px) to mask pixel coordinates (float). */
export function pointerToMask(px: number, py: number, displayW: number, displayH: number, size: number): { x: number; y: number } {
  return { x: (px / Math.max(1, displayW)) * size, y: (py / Math.max(1, displayH)) * size };
}
