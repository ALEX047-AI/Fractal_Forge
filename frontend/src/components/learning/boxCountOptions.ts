/** Fractals offered by the box-counting demos (geometric self-similar sets and natural-looking IFS). */
import type { FractalParams, ResearchTarget } from '../../api/types';
import { demoParams } from './math';

export interface MeasureOption {
  id: string;
  params: FractalParams;
  target: ResearchTarget;
  palette: string;
}

export const GEOMETRIC_OPTIONS: MeasureOption[] = [
  {
    id: 'sierpinski',
    params: demoParams({ fractal: 'sierpinski', center_x: 0, center_y: 0.2, span: 2.4, depth: 12 }),
    target: 'set',
    palette: 'aurora'
  },
  {
    id: 'koch',
    params: demoParams({ fractal: 'koch', center_x: 0, center_y: 0, span: 2.6, depth: 7, fill: false }),
    target: 'boundary',
    palette: 'ocean'
  },
  {
    id: 'carpet',
    params: demoParams({ fractal: 'carpet', center_x: 0, center_y: 0, span: 2.3, depth: 7 }),
    target: 'set',
    palette: 'scientific'
  }
];
export const NATURAL_OPTIONS: MeasureOption[] = [
  {
    id: 'fern',
    params: demoParams({ fractal: 'fern', center_x: 0.25, center_y: 5, span: 7.5, points: 800000, seed: 1 }),
    target: 'set',
    palette: 'viridis'
  },
  {
    id: 'dragon',
    params: demoParams({ fractal: 'dragon', center_x: 0.35, center_y: -0.15, span: 1.9, depth: 16 }),
    target: 'boundary',
    palette: 'fire'
  }
];
