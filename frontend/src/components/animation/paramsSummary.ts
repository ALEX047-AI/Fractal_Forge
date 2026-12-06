import type { FractalId, FractalParams } from '../../api/types';
import { formatComplex, formatZoom } from '../../lib/view';
import type { Translate as T } from '../../lib/i18n';

/** Families whose constant c is part of the picture (shown in the summary). */
const C_FAMILIES = new Set<FractalId>(['julia', 'multijulia', 'phoenix', 'formula']);

/** Label/value rows describing the parameters of a keyframe or interpolated state. */
export function paramsSummary(p: Partial<FractalParams>, t: T, fractalName: (id: string | undefined) => string) {
  const rows: [string, string][] = [[t('anim.p.fractal'), fractalName(p.fractal)]];
  if (typeof p.center_x === 'number' && typeof p.center_y === 'number')
    rows.push([t('anim.p.center'), formatComplex(p.center_x, p.center_y, 8)]);
  if (typeof p.span === 'number') rows.push([t('anim.p.span'), `${p.span.toExponential(3)} · ${formatZoom(p.span)}`]);
  if (typeof p.max_iter === 'number') rows.push([t('anim.p.iter'), String(p.max_iter)]);
  if (
    typeof p.c_re === 'number' &&
    typeof p.c_im === 'number' &&
    p.fractal !== undefined &&
    C_FAMILIES.has(p.fractal)
  ) {
    rows.push(['c', formatComplex(p.c_re, p.c_im, 6)]);
  }
  if (typeof p.rotation === 'number' && p.rotation) rows.push([t('anim.p.rotation'), `${p.rotation.toFixed(2)}°`]);
  return rows;
}
