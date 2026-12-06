/**
 * Float64 JavaScript mirror of the GPU shader (shader2d.ts) for unit tests.
 *
 * It follows the shader structure step by step (pixel mapping, family step,
 * escape test, smooth count, colour index) but in float64, so tests can check
 * it against values produced by the server reference (backend/core) and thereby
 * pin the conventions the shader implements. It is not used for rendering.
 */
import type { ColorParams, FractalParams } from '../../api/types';
import { effectivePower, FAMILY_CODE } from './engine';

/** Plane coordinates of sub-sample (col, row) of a (W·ss)×(H·ss) grid — viewport.py `grid()`. */
export function pixelToPlane(
  p: Pick<FractalParams, 'center_x' | 'center_y' | 'span' | 'rotation'>,
  col: number,
  row: number,
  width: number,
  height: number
): [number, number] {
  const s = p.span / width;
  let u = (col + 0.5 - width / 2) * s;
  let v = (height / 2 - (row + 0.5)) * s;
  if (p.rotation) {
    const a = (p.rotation * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    [u, v] = [u * ca - v * sa, u * sa + v * ca];
  }
  return [p.center_x + u, p.center_y + v];
}

export interface EscapeResult {
  escaped: boolean;
  iter: number;
  mu: number;
}

export function escapeAt(p: FractalParams, x: number, y: number): EscapeResult {
  const fam = FAMILY_CODE[p.fractal] ?? 0;
  const { power, ipow } = effectivePower(p);
  const julia = fam === 1 || fam === 4 || fam === 6;
  let zx = julia ? x : 0;
  let zy = julia ? y : 0;
  const cx = julia ? p.c_re : x;
  const cy = julia ? p.c_im : y;
  if (fam === 0) {
    const xq = x - 0.25;
    const q = xq * xq + y * y;
    if (q * (q + xq) <= 0.25 * y * y || (x + 1) * (x + 1) + y * y <= 0.0625)
      return { escaped: false, iter: 0, mu: NaN };
  }
  const r2 = p.escape_radius * p.escape_radius;
  const logR = Math.log(p.escape_radius);
  const logP = Math.log(power);
  let ox = 0;
  let oy = 0;
  for (let i = 1; i <= p.max_iter; i++) {
    let nx: number;
    let ny: number;
    if (fam === 2) {
      const ax = Math.abs(zx);
      const ay = Math.abs(zy);
      nx = ax * ax - ay * ay + cx;
      ny = 2 * ax * ay + cy;
    } else if (fam === 5) {
      nx = zx * zx - zy * zy + cx;
      ny = -2 * zx * zy + cy;
    } else if (fam === 6) {
      nx = zx * zx - zy * zy + cx + (p.phoenix_re * ox - p.phoenix_im * oy);
      ny = 2 * zx * zy + cy + (p.phoenix_re * oy + p.phoenix_im * ox);
      ox = zx;
      oy = zy;
    } else if (fam === 0 || fam === 1 || ipow === 2) {
      nx = zx * zx - zy * zy + cx;
      ny = 2 * zx * zy + cy;
    } else if (ipow > 0) {
      let wx = zx;
      let wy = zy;
      for (let k = 1; k < ipow; k++) [wx, wy] = [wx * zx - wy * zy, wx * zy + wy * zx];
      nx = wx + cx;
      ny = wy + cy;
    } else {
      const r = Math.hypot(zx, zy);
      const th = Math.atan2(zy, zx) * power;
      const rp = Math.pow(r, power);
      nx = rp * Math.cos(th) + cx;
      ny = rp * Math.sin(th) + cy;
    }
    zx = nx;
    zy = ny;
    const m2 = zx * zx + zy * zy;
    if (!(m2 <= r2)) {
      let mu = i;
      if (p.smooth && m2 > 1 && Number.isFinite(m2)) {
        const lz = 0.5 * Math.log(m2);
        const nu = Math.log(Math.max(lz / logR, 1e-300)) / logP;
        mu = Math.max(i + 1 - nu, 0);
      }
      return { escaped: true, iter: i, mu };
    }
  }
  return { escaped: false, iter: 0, mu: NaN };
}

/** LUT index of an escaped point (colorize.py `_shape_t` + `_lut_lookup`). */
export function lutIndex(
  mu: number,
  maxIter: number,
  c: Pick<ColorParams, 'color_mode' | 'color_density' | 'color_offset' | 'contrast' | 'invert'>,
  lutSize: number
): number {
  let t: number;
  let wrap: boolean;
  if (c.color_mode === 'normalized') {
    t = (mu / Math.max(maxIter, 1)) * c.color_density;
    wrap = c.color_density > 1;
  } else if (c.color_mode === 'log') {
    t = (Math.log1p(mu) / Math.log1p(Math.max(maxIter, 1))) * c.color_density;
    wrap = c.color_density > 1;
  } else {
    t = mu * c.color_density * 0.02;
    wrap = true;
  }
  t += c.color_offset;
  t = wrap ? t - Math.floor(t) : Math.min(1, Math.max(0, t));
  if (c.contrast !== 1) t = Math.pow(t, 1 / c.contrast);
  if (c.invert) t = 1 - t;
  return Math.min(lutSize - 1, Math.max(0, Math.trunc(t * (lutSize - 1))));
}

/** Escape iteration per pixel (0 = inside) for a small grid, row 0 = top. */
export function escapeGrid(p: FractalParams, width: number, height: number): Int32Array {
  const out = new Int32Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const [x, y] = pixelToPlane(p, i, j, width, height);
      const r = escapeAt(p, x, y);
      out[j * width + i] = r.escaped ? r.iter : 0;
    }
  }
  return out;
}
