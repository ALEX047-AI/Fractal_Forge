/** TypeScript mirror of the backend contracts (backend/api/schemas.py). */

/** Text the backend sends in both languages as [ru, en]; older payloads carry a single string. */
export type LocalizedText = [string, string] | string;

export type FractalId =
  | 'mandelbrot'
  | 'julia'
  | 'burningship'
  | 'multibrot'
  | 'multijulia'
  | 'tricorn'
  | 'phoenix'
  | 'newton'
  | 'lyapunov'
  | 'sierpinski'
  | 'carpet'
  | 'cantor'
  | 'koch'
  | 'dragon'
  | 'fern'
  | 'formula';

export type FractalKind = 'escape' | 'newton' | 'lyapunov' | 'mask' | 'density';

export interface FractalParams {
  fractal: FractalId;
  center_x: number;
  center_y: number;
  /** exact decimal centre for deep zoom (perturbation); absent at normal zoom */
  center_x_hp?: string | null;
  center_y_hp?: string | null;
  span: number;
  rotation: number;
  max_iter: number;
  escape_radius: number;
  power: number;
  c_re: number;
  c_im: number;
  phoenix_re: number;
  phoenix_im: number;
  newton_degree: number;
  relax_re: number;
  relax_im: number;
  depth: number;
  fill: boolean;
  points: number;
  seed: number;
  lyapunov_seq: string;
  formula: string;
  formula_mode: 'mandelbrot' | 'julia';
  formula_params: Record<string, number[]>;
  smooth: boolean;
}

export interface Stop {
  pos: number;
  color: string;
}

export type ColorMode = 'cyclic' | 'normalized' | 'log' | 'histogram';
export type Interpolation = 'linear' | 'smooth' | 'step';

export interface ColorParams {
  palette: string;
  stops: Stop[] | null;
  interpolation: Interpolation;
  color_mode: ColorMode;
  color_density: number;
  color_offset: number;
  contrast: number;
  invert: boolean;
  interior_color: string;
}

export interface RenderOutput {
  width: number;
  height: number;
  supersample?: number;
  format?: 'png' | 'jpeg' | 'webp';
  quality?: number;
}

export type RenderRequest = FractalParams & ColorParams & RenderOutput;

export interface RenderStats {
  kind: FractalKind;
  inside_fraction: number;
  precision_ok: boolean;
  value_min?: number;
  value_max?: number;
  value_mean?: number;
  compute_ms: number;
  color_ms: number;
  cached: boolean;
  width: number;
  height: number;
  supersample: number;
  formula?: FormulaAnalysis;
}

export interface ParamSpec {
  key: string;
  label: [string, string];
  type: 'int' | 'float' | 'bool' | 'string';
  default: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  pattern?: string;
}

export interface FractalSpec {
  id: FractalId;
  kind: FractalKind;
  name: [string, string];
  /** human-readable iteration rule; [ru, en] (plain string from older servers) */
  formula: LocalizedText;
  view: { center_x: number; center_y: number; span: number; rotation?: number };
  params: ParamSpec[];
  smooth: boolean;
  dimension?: { set?: number; boundary?: number; formula?: string; note?: LocalizedText };
}

export interface PaletteSpec {
  id: string;
  name: [string, string];
  stops: Stop[];
  interpolation?: Interpolation;
  custom?: boolean;
}

export interface FormulaExample {
  id: string;
  name: [string, string];
  formula: string;
  mode: 'mandelbrot' | 'julia';
  params: Record<string, number[]>;
  c?: number[];
  escape_radius?: number;
  /** documentation fields of the built-in library (backend/formula EXAMPLES) */
  family?: string;
  description?: [string, string];
  view?: { center_x: number; center_y: number; span: number };
}

export interface Catalog {
  version: string;
  engine: string;
  fractals: FractalSpec[];
  three_d: {
    id: string;
    name: [string, string];
    params: ParamSpec[];
    dimension?: { set?: number; formula?: string };
  }[];
  palettes: PaletteSpec[];
  color_modes: ColorMode[];
  formula: { functions: string[]; constants: string[]; variables: string[]; examples: FormulaExample[] };
  discovery: {
    spaces: Record<string, Record<string, [number, number, 'lin' | 'log', 'float' | 'int']>>;
    weights: Record<string, number>;
    metrics: string[];
  };
  research: {
    targets: string[];
    references: { id: string; name: [string, string]; theory: number; formula: string }[];
  };
  animation: { easings: string[]; formats: string[] };
  limits: {
    max_render_pixels: number;
    max_export_pixels: number;
    max_side: number;
    max_iter: number;
    max_3d_pixels: number;
    max_animation_frames: number;
  };
}

export interface Health {
  status: string;
  version: string;
  engine: string;
  jit: string;
  jit_available: boolean;
  ffmpeg: boolean;
}

export interface FormulaAnalysis {
  ok: boolean;
  canonical?: string;
  variables?: string[];
  functions?: string[];
  nodes?: number;
  degree?: number | null;
  unused_params?: string[];
  warnings?: string[];
  /** localised by the server according to Accept-Language */
  error?: string;
  /** machine code of the error (backend/messages), e.g. formula_unknown_variable */
  code?: string;
  params?: Record<string, unknown>;
  position?: number | null;
}

export interface BoxRow {
  box_size: number;
  count: number;
  log_inv_size: number;
  log_count: number;
  used_in_fit: boolean;
  local_slope: number | null;
}

export type ResearchTarget = 'set' | 'boundary' | 'exterior';

export interface MeasureResult {
  dimension: number;
  intercept: number;
  r_squared: number;
  stderr: number;
  ci95: [number, number];
  rows: BoxRow[];
  fit_range: [number, number] | null;
  scales_used: number;
  fill_fraction: number;
  warnings: string[];
  method: string;
  config: Record<string, unknown>;
  config_hash?: string;
  target: ResearchTarget;
  target_label?: string;
  reference?: { value: number; formula?: string; note?: LocalizedText | null; kind: string; deviation?: number } | null;
  elapsed_ms?: number;
  mask_png?: string;
  mask_pixels?: number;
  mask_shape?: [number, number];
  image?: { threshold: number; invert: boolean; width: number; height: number; format: string };
}

export interface ValidationRow {
  id: string;
  name: [string, string];
  theory: number;
  formula: string;
  estimate: number;
  error: number;
  r_squared: number;
  ci_low: number;
  ci_high: number;
  resolution: number;
  fit_range: [number, number];
}

export type JobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface Job<R = unknown> {
  id: string;
  kind: string;
  status: JobStatus;
  progress: number;
  message: string;
  error: string | null;
  created: number;
  started: number | null;
  finished: number | null;
  has_file: boolean;
  file_name: string | null;
  result?: R;
}

export interface DiscoveryMetrics {
  entropy: number;
  edge_density: number;
  complexity: number;
  diversity: number;
  dimension: number;
  dimension_raw: number | null;
  inside_fraction: number;
  score: number;
  error?: string;
}

export interface DiscoveryCandidate {
  rank: number;
  index: number;
  params: Partial<FractalParams>;
  metrics: DiscoveryMetrics;
  thumbnail: string;
}

export interface DiscoveryResult {
  candidates: DiscoveryCandidate[];
  history: number[];
  evaluations: number;
  best_score: number;
  elapsed_ms: number;
  config: Record<string, unknown>;
  disclaimer: string;
}

export type Easing = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'hold';

export interface Keyframe {
  time: number;
  params: Partial<FractalParams>;
  color: Partial<ColorParams>;
  easing: Easing;
}

export interface ProjectFile {
  schema_version: 'fractalforge.project.v2';
  app_version?: string;
  engine_version?: string;
  id?: string;
  name: string;
  created?: number;
  modified?: number;
  fractal: Partial<FractalParams>;
  color: Partial<ColorParams>;
  bookmarks: Bookmark[];
  formulas: SavedFormula[];
  palettes: PaletteSpec[];
  experiments: SavedExperiment[];
  discoveries: unknown[];
  animation: { keyframes?: Keyframe[]; duration?: number; fps?: number };
  studio3d: Record<string, unknown>;
  output?: { width?: number; height?: number };
  notes: string;
  migrated_from?: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  modified: number | null;
  fractal: FractalId | null;
  ok: boolean;
  error?: string;
}

export interface Bookmark {
  id: string;
  name: string;
  params: FractalParams;
  color: ColorParams;
  ts: number;
}

export interface SavedFormula {
  id: string;
  name: string;
  formula: string;
  mode: 'mandelbrot' | 'julia';
  params: Record<string, number[]>;
  c?: number[];
  escape_radius?: number;
  ts?: number;
}

export interface SavedExperiment {
  id: string;
  name: string;
  kind: string;
  config: Record<string, unknown>;
  result: unknown;
  ts: number;
}
