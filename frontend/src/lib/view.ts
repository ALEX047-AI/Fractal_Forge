/**
 * Pure viewport math shared by all 2D views. Mirrors backend/core/viewport.py:
 * span = visible width in plane units, imaginary axis points up, pixel centres sampled.
 *
 * Deep zoom: below HP_SPAN the centre is additionally kept as exact decimal
 * strings (center_x_hp / center_y_hp, BigInt fixed point in ./hpdec); the float
 * centre is then always Number(hp). Zoom and pan add float offsets (which are
 * small, ~span, and exact) to the decimal centre, so no precision is lost.
 */
import { addFloat, diffToNumber, hpDigits, isHp, floatToDec, roundDec } from './hpdec';

export interface ViewLike {
  center_x: number;
  center_y: number;
  span: number;
  rotation?: number;
  center_x_hp?: string | null;
  center_y_hp?: string | null;
}

export const REFERENCE_SPAN = 3.4;
export const MIN_SPAN = 1e-13;
export const MAX_SPAN = 1e4;
/** Families with a server deep-zoom path (perturbation) and its verified limit. */
export const DEEP_FAMILIES = ['mandelbrot', 'julia'];
export const DEEP_MIN_SPAN = 1e-290;
/** Below this width (relative to max(1, |centre|)) the centre is tracked as decimal strings. */
export const HP_SPAN = 1e-9;

export const minSpanFor = (fractal: string): number => (DEEP_FAMILIES.includes(fractal) ? DEEP_MIN_SPAN : MIN_SPAN);

export function hasHp(v: Partial<ViewLike>): boolean {
  return isHp(v.center_x_hp) && isHp(v.center_y_hp);
}

function needsHp(v: ViewLike): boolean {
  return v.span < HP_SPAN * Math.max(1, Math.abs(v.center_x), Math.abs(v.center_y));
}

/**
 * Move the centre by a float offset (du, dv). In the deep range the decimal
 * centre is updated exactly; above it the hp strings are dropped.
 */
export function shiftCenter<T extends ViewLike>(v: T, du: number, dv: number, span = v.span): T {
  const next = { ...v, span };
  if (!needsHp(next)) {
    const out = { ...next, center_x: v.center_x + du, center_y: v.center_y + dv };
    if ('center_x_hp' in out || 'center_y_hp' in out) {
      out.center_x_hp = null;
      out.center_y_hp = null;
    }
    return out;
  }
  const d = hpDigits(Math.min(span, v.span));
  const hx = hasHp(v) ? (v.center_x_hp as string) : floatToDec(v.center_x, d);
  const hy = hasHp(v) ? (v.center_y_hp as string) : floatToDec(v.center_y, d);
  const nx = du === 0 ? roundDec(hx, d) : addFloat(hx, du, d);
  const ny = dv === 0 ? roundDec(hy, d) : addFloat(hy, dv, d);
  return { ...next, center_x: Number(nx), center_y: Number(ny), center_x_hp: nx, center_y_hp: ny };
}

/** Drop hp strings that no longer describe the float centre (e.g. a view set elsewhere). */
export function reconcileHp<T extends Partial<ViewLike>>(v: T): T {
  if (v.center_x_hp == null && v.center_y_hp == null) return v;
  const ok = hasHp(v) && Number(v.center_x_hp) === v.center_x && Number(v.center_y_hp) === v.center_y;
  return ok ? v : { ...v, center_x_hp: null, center_y_hp: null };
}

/** Exact screen-space offset (px) of plane point `b` (another view's centre) in view `v`. */
export function centerToScreen(v: ViewLike, b: ViewLike, w: number, h: number): { px: number; py: number } {
  if (hasHp(v) && hasHp(b)) {
    const d = hpDigits(Math.min(v.span, b.span));
    const dx = diffToNumber(b.center_x_hp as string, v.center_x_hp as string, d);
    const dy = diffToNumber(b.center_y_hp as string, v.center_y_hp as string, d);
    return planeToScreen({ ...v, center_x: 0, center_y: 0 }, dx, dy, w, h);
  }
  return planeToScreen(v, b.center_x, b.center_y, w, h);
}

/** Exact plane coordinates (decimal strings) of a screen pixel in a deep view. */
export function screenToPlaneHp(v: ViewLike, px: number, py: number, w: number, h: number): { x: string; y: string } {
  const p = screenToPlane({ ...v, center_x: 0, center_y: 0 }, px, py, w, h);
  const d = hpDigits(v.span);
  const hx = hasHp(v) ? (v.center_x_hp as string) : floatToDec(v.center_x, d);
  const hy = hasHp(v) ? (v.center_y_hp as string) : floatToDec(v.center_y, d);
  return { x: addFloat(hx, p.x, d), y: addFloat(hy, p.y, d) };
}

/** log10 of the magnification relative to the reference width. */
export function zoomExponent(span: number, reference = REFERENCE_SPAN): number {
  return Math.log10(reference / span);
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Screen pixel (px, py) in an element of size (w, h) -> plane coordinates. */
export function screenToPlane(v: ViewLike, px: number, py: number, w: number, h: number): { x: number; y: number } {
  const s = v.span / w;
  let u = (px - w / 2) * s;
  let q = (h / 2 - py) * s;
  const r = v.rotation || 0;
  if (r) {
    const a = rad(r);
    [u, q] = [u * Math.cos(a) - q * Math.sin(a), u * Math.sin(a) + q * Math.cos(a)];
  }
  return { x: v.center_x + u, y: v.center_y + q };
}

export function planeToScreen(v: ViewLike, x: number, y: number, w: number, h: number): { px: number; py: number } {
  let u = x - v.center_x;
  let q = y - v.center_y;
  const r = v.rotation || 0;
  if (r) {
    const a = -rad(r);
    [u, q] = [u * Math.cos(a) - q * Math.sin(a), u * Math.sin(a) + q * Math.cos(a)];
  }
  const s = v.span / w;
  return { px: u / s + w / 2, py: h / 2 - q / s };
}

/**
 * Zoom by `factor` (>1 = closer) keeping the plane point under the cursor fixed.
 * `minSpan` bounds the depth (MIN_SPAN = float64; DEEP_MIN_SPAN for perturbation families).
 */
export function zoomAt<T extends ViewLike>(
  v: T,
  factor: number,
  px: number,
  py: number,
  w: number,
  h: number,
  minSpan = MIN_SPAN
): T {
  const span = Math.min(MAX_SPAN, Math.max(minSpan, v.span / factor));
  if (span === v.span) return v;
  // offset of the cursor from the centre, before and after (relative, so exact enough at any depth)
  const before = screenToPlane({ ...v, center_x: 0, center_y: 0 }, px, py, w, h);
  const after = screenToPlane({ ...v, center_x: 0, center_y: 0, span }, px, py, w, h);
  return shiftCenter(v, before.x - after.x, before.y - after.y, span);
}

/** Pan by a screen displacement (dx, dy) in pixels. */
export function panBy<T extends ViewLike>(v: T, dx: number, dy: number, w: number): T {
  const s = v.span / w;
  let u = -dx * s;
  let q = dy * s;
  const r = v.rotation || 0;
  if (r) {
    const a = rad(r);
    [u, q] = [u * Math.cos(a) - q * Math.sin(a), u * Math.sin(a) + q * Math.cos(a)];
  }
  return shiftCenter(v, u, q);
}

export function zoomLevel(span: number, reference = REFERENCE_SPAN): number {
  return reference / span;
}

export function formatZoom(span: number, reference = REFERENCE_SPAN): string {
  const z = zoomLevel(span, reference);
  if (z >= 1e5 || z < 0.01) return `${z.toExponential(2)}×`;
  return `${z.toFixed(z < 10 ? 2 : 0)}×`;
}

export function formatCoord(v: number, digits = 10): string {
  if (!Number.isFinite(v)) return '—';
  const s = v.toFixed(digits).replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
}

export function formatComplex(x: number, y: number, digits = 8): string {
  return `${formatCoord(x, digits)} ${y < 0 ? '−' : '+'} ${formatCoord(Math.abs(y), digits)}i`;
}

/** Digits needed to show coordinates meaningfully at the current zoom. */
export function coordDigits(span: number, width = 1000): number {
  return Math.min(16, Math.max(4, Math.ceil(-Math.log10(span / width)) + 2));
}

/** float64 can resolve pixels only while pixel size >> eps * |centre|. */
export function precisionOk(v: ViewLike, width: number): boolean {
  const scale = Math.max(1, Math.abs(v.center_x), Math.abs(v.center_y));
  return v.span / width > scale * 2.2e-16 * 64;
}
