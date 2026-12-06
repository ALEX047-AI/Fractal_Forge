/**
 * Built-in gallery presets.
 *
 * Coordinates follow the backend viewport convention: `span` is the visible
 * width in plane units, the imaginary axis points UP (center_y = Im of the
 * centre). Every preset was checked with a server render (inside fraction is
 * neither 0 nor 1 for escape-time views, the structure is visible).
 *
 * This module has no runtime imports so it can be used by tests and scripts.
 */
import type { ColorParams, FractalId, FractalParams } from '../../api/types';

export type PresetCategory = 'escape' | 'newton' | 'lyapunov' | 'geometric' | 'ifs';

export type PaletteId =
  | 'cosmic'
  | 'aurora'
  | 'inferno'
  | 'ocean'
  | 'neon'
  | 'mono'
  | 'gold'
  | 'deepspace'
  | 'scientific'
  | 'fire'
  | 'glacier'
  | 'viridis';

export const PALETTE_IDS: PaletteId[] = [
  'cosmic',
  'aurora',
  'inferno',
  'ocean',
  'neon',
  'mono',
  'gold',
  'deepspace',
  'scientific',
  'fire',
  'glacier',
  'viridis'
];

export interface Preset {
  id: string;
  name: [string, string];
  note: [string, string];
  category: PresetCategory;
  params: Partial<FractalParams> & { fractal: FractalId };
  color: Partial<ColorParams> & { palette: PaletteId };
}

export const PRESETS: Preset[] = [
  {
    id: 'mandelbrot-classic',
    name: ['Классический Мандельброт', 'Classic Mandelbrot'],
    note: ['Полный вид: главная кардиоида и круг периода 2', 'Full view: main cardioid and period-2 bulb'],
    category: 'escape',
    params: { fractal: 'mandelbrot', power: 2, center_x: -0.6, center_y: 0, span: 3.4, max_iter: 250 },
    color: { palette: 'cosmic' }
  },
  {
    id: 'seahorse-valley',
    name: ['Долина морских коньков', 'Seahorse Valley'],
    note: [
      'Спирали между кардиоидой и кругом периода 2, c ≈ −0.7436 + 0.1318i',
      'Spirals between the cardioid and the period-2 bulb, c ≈ −0.7436 + 0.1318i'
    ],
    category: 'escape',
    params: {
      fractal: 'mandelbrot',
      power: 2,
      center_x: -0.743643887,
      center_y: 0.131825904,
      span: 0.012,
      max_iter: 600
    },
    color: { palette: 'aurora' }
  },
  {
    id: 'elephant-valley',
    name: ['Долина слонов', 'Elephant Valley'],
    note: ['Правее точки возврата кардиоиды, c ≈ 0.30 + 0.02i', 'Right of the cardioid cusp, c ≈ 0.30 + 0.02i'],
    category: 'escape',
    params: { fractal: 'mandelbrot', power: 2, center_x: 0.3, center_y: 0.0215, span: 0.01, max_iter: 800 },
    color: { palette: 'gold' }
  },
  {
    id: 'double-spiral',
    name: ['Двойная спираль', 'Double spiral'],
    note: ['Спираль у c ≈ −0.77568 + 0.13647i (масштаб ≈ 8500×)', 'Spiral near c ≈ −0.77568 + 0.13647i (zoom ≈ 8500×)'],
    category: 'escape',
    params: {
      fractal: 'mandelbrot',
      power: 2,
      center_x: -0.77568377,
      center_y: 0.13646737,
      span: 0.0004,
      max_iter: 1500
    },
    color: { palette: 'inferno' }
  },
  {
    id: 'mini-mandelbrot',
    name: ['Мини-Мандельброт', 'Mini Mandelbrot'],
    note: ['Копия множества периода 3 на вещественной оси, c ≈ −1.7549', 'Period-3 copy on the real axis, c ≈ −1.7549'],
    category: 'escape',
    params: { fractal: 'mandelbrot', power: 2, center_x: -1.7548776662, center_y: 0, span: 0.04, max_iter: 600 },
    color: { palette: 'deepspace' }
  },
  {
    id: 'julia-dendrite',
    name: ['Дендрит Жюлиа (c = i)', 'Julia dendrite (c = i)'],
    note: ['Множество без внутренности: дерево без площади', 'A set without interior: a tree of zero area'],
    category: 'escape',
    params: { fractal: 'julia', power: 2, center_x: 0, center_y: 0, span: 3.4, c_re: 0, c_im: 1, max_iter: 400 },
    color: { palette: 'ocean' }
  },
  {
    id: 'douady-rabbit',
    name: ['Кролик Дуади', 'Douady rabbit'],
    note: ['c = −0.123 + 0.745i, притягивающий цикл периода 3', 'c = −0.123 + 0.745i, attracting 3-cycle'],
    category: 'escape',
    params: {
      fractal: 'julia',
      power: 2,
      center_x: 0,
      center_y: 0,
      span: 3.2,
      c_re: -0.123,
      c_im: 0.745,
      max_iter: 300
    },
    color: { palette: 'neon' }
  },
  {
    id: 'san-marco',
    name: ['Сан-Марко (c = −0.75)', 'San Marco (c = −0.75)'],
    note: ['Параболический случай на границе базилики', 'Parabolic case at the edge of the basilica'],
    category: 'escape',
    params: { fractal: 'julia', power: 2, center_x: 0, center_y: 0, span: 3.6, c_re: -0.75, c_im: 0, max_iter: 600 },
    color: { palette: 'glacier' }
  },
  {
    id: 'siegel-disk',
    name: ['Диск Зигеля', 'Siegel disk'],
    note: ['c на границе кардиоиды с золотым углом вращения', 'c on the cardioid with golden-mean rotation'],
    category: 'escape',
    params: {
      fractal: 'julia',
      power: 2,
      center_x: 0,
      center_y: 0,
      span: 3.0,
      c_re: -0.390540870218399,
      c_im: -0.586787907346969,
      max_iter: 800
    },
    color: { palette: 'viridis' }
  },
  {
    id: 'burning-ship',
    name: ['Горящий корабль', 'Burning Ship'],
    note: ['Полный вид семейства', 'Full view of the family'],
    category: 'escape',
    params: { fractal: 'burningship', center_x: -0.45, center_y: -0.5, span: 3.6, max_iter: 250 },
    color: { palette: 'fire' }
  },
  {
    id: 'burning-ship-detail',
    name: ['«Корабль» (деталь)', 'The “ship” (detail)'],
    note: [
      'Деталь около c ≈ −1.762 − 0.028i; вид повёрнут на 180°, чтобы «мачты» смотрели вверх (ось Im направлена вверх)',
      'Detail near c ≈ −1.762 − 0.028i; view rotated 180° so the “masts” point up (Im axis points up)'
    ],
    category: 'escape',
    params: { fractal: 'burningship', center_x: -1.762, center_y: -0.028, span: 0.1, rotation: 180, max_iter: 400 },
    color: { palette: 'inferno' }
  },
  {
    id: 'multibrot-3',
    name: ['Мультиброт p = 3', 'Multibrot p = 3'],
    note: ['zₙ₊₁ = zₙ³ + c, симметрия второго порядка', 'zₙ₊₁ = zₙ³ + c, two-fold symmetry'],
    category: 'escape',
    params: { fractal: 'multibrot', center_x: 0, center_y: 0, span: 3.2, power: 3, max_iter: 250 },
    color: { palette: 'deepspace' }
  },
  {
    id: 'multibrot-5',
    name: ['Мультиброт p = 5', 'Multibrot p = 5'],
    note: ['zₙ₊₁ = zₙ⁵ + c, четыре лепестка', 'zₙ₊₁ = zₙ⁵ + c, four lobes'],
    category: 'escape',
    params: { fractal: 'multibrot', center_x: 0, center_y: 0, span: 3.0, power: 5, max_iter: 250 },
    color: { palette: 'aurora' }
  },
  {
    id: 'tricorn',
    name: ['Трикорн', 'Tricorn'],
    note: ['zₙ₊₁ = conj(zₙ)² + c', 'zₙ₊₁ = conj(zₙ)² + c'],
    category: 'escape',
    params: { fractal: 'tricorn', center_x: -0.3, center_y: 0, span: 3.6, max_iter: 250 },
    color: { palette: 'scientific' }
  },
  {
    id: 'phoenix',
    name: ['Феникс', 'Phoenix'],
    note: ['c = 0.5667, p = −0.5 (поворот 90°)', 'c = 0.5667, p = −0.5 (rotated 90°)'],
    category: 'escape',
    params: {
      fractal: 'phoenix',
      center_x: 0,
      center_y: 0,
      span: 3.4,
      rotation: 90,
      c_re: 0.5667,
      c_im: 0,
      phoenix_re: -0.5,
      phoenix_im: 0,
      max_iter: 300
    },
    color: { palette: 'gold' }
  },
  {
    id: 'newton-3',
    name: ['Ньютон, z³ − 1', 'Newton, z³ − 1'],
    note: ['Бассейны трёх корней из единицы', 'Basins of the three cube roots of unity'],
    category: 'newton',
    params: {
      fractal: 'newton',
      center_x: 0,
      center_y: 0,
      span: 3.0,
      newton_degree: 3,
      relax_re: 1,
      relax_im: 0,
      max_iter: 60
    },
    color: { palette: 'neon' }
  },
  {
    id: 'newton-5',
    name: ['Ньютон, z⁵ − 1', 'Newton, z⁵ − 1'],
    note: ['Пять бассейнов притяжения', 'Five basins of attraction'],
    category: 'newton',
    params: {
      fractal: 'newton',
      center_x: 0,
      center_y: 0,
      span: 3.0,
      newton_degree: 5,
      relax_re: 1,
      relax_im: 0,
      max_iter: 60
    },
    color: { palette: 'cosmic' }
  },
  {
    id: 'lyapunov-aabab',
    name: ['Ляпунов AABAB', 'Lyapunov AABAB'],
    note: ['Логистическое отображение с чередованием r = a, b', 'Logistic map with alternating r = a, b'],
    category: 'lyapunov',
    params: { fractal: 'lyapunov', center_x: 3.4, center_y: 3.4, span: 1.2, lyapunov_seq: 'AABAB', max_iter: 200 },
    color: { palette: 'gold' }
  },
  {
    id: 'sierpinski',
    name: ['Треугольник Серпинского', 'Sierpinski triangle'],
    note: ['D = log 3 / log 2 ≈ 1.585', 'D = log 3 / log 2 ≈ 1.585'],
    category: 'geometric',
    params: { fractal: 'sierpinski', center_x: 0, center_y: 0.2, span: 2.4, depth: 8 },
    color: { palette: 'aurora' }
  },
  {
    id: 'carpet',
    name: ['Ковёр Серпинского', 'Sierpinski carpet'],
    note: ['D = log 8 / log 3 ≈ 1.893', 'D = log 8 / log 3 ≈ 1.893'],
    category: 'geometric',
    params: { fractal: 'carpet', center_x: 0, center_y: 0, span: 2.3, depth: 5 },
    color: { palette: 'scientific' }
  },
  {
    id: 'koch',
    name: ['Снежинка Коха', 'Koch snowflake'],
    note: ['Граница: D = log 4 / log 3 ≈ 1.262', 'Boundary: D = log 4 / log 3 ≈ 1.262'],
    category: 'geometric',
    params: { fractal: 'koch', center_x: 0, center_y: 0, span: 2.6, depth: 5, fill: false },
    color: { palette: 'ocean' }
  },
  {
    id: 'dragon',
    name: ['Кривая дракона', 'Heighway dragon'],
    note: ['Граница: D ≈ 1.5236', 'Boundary: D ≈ 1.5236'],
    category: 'geometric',
    params: { fractal: 'dragon', center_x: 0.35, center_y: -0.15, span: 1.9, depth: 14 },
    color: { palette: 'fire' }
  },
  {
    id: 'cantor',
    name: ['Пыль Кантора', 'Cantor dust'],
    note: ['D = log 4 / log 3 ≈ 1.262', 'D = log 4 / log 3 ≈ 1.262'],
    category: 'geometric',
    params: { fractal: 'cantor', center_x: 0, center_y: 0, span: 2.3, depth: 3 },
    color: { palette: 'mono' }
  },
  {
    id: 'barnsley-fern',
    name: ['Папоротник Барнсли', 'Barnsley fern'],
    note: ['Система итерированных функций (4 аффинных отображения)', 'Iterated function system (4 affine maps)'],
    category: 'ifs',
    params: { fractal: 'fern', center_x: 0.25, center_y: 5.0, span: 7.5, points: 800000, seed: 1 },
    color: { palette: 'viridis' }
  }
];

export const PRESET_CATEGORIES: PresetCategory[] = ['escape', 'newton', 'lyapunov', 'geometric', 'ifs'];
