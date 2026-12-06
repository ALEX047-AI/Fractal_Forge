/** Hooks shared by the Research Lab tabs (kept apart from components for Fast Refresh). */
import type { FractalId, FractalParams } from '../../api/types';
import { paramsForFamily } from '../../lib/defaults';
import { useFF } from '../../lib/store';
import { describeParams, type BatchParams } from './batchLib';

export type SourceId = 'studio' | FractalId;

/** Parameters of a measurement source: the current Studio state or a catalogue family default. */
export function useSourceParams(source: SourceId): FractalParams {
  const { params, spec } = useFF();
  if (source === 'studio') return params;
  const s = spec(source);
  return s ? paramsForFamily(s) : params;
}

export function useLogLogLabels() {
  const { t } = useFF();
  return {
    x: t('research.axis.logInvS'),
    y: t('research.axis.logN'),
    fit: t('research.chart.fit'),
    inFit: t('research.chart.inFit'),
    outFit: t('research.chart.outFit'),
    aria: t('research.chart.loglogAria')
  };
}

export function useParamsText() {
  const { t } = useFF();
  return (p: BatchParams) =>
    describeParams(p, {
      otsu: t('research.batch.otsu'),
      fixed: t('research.batch.fixed'),
      inv: t('research.image.invert'),
      set: t('research.image.targetSet'),
      boundary: t('research.image.targetBoundary'),
      auto: t('research.fit.auto')
    });
}
