import type { Dict } from '../index';

/** GPU (WebGL) 2D rendering and deep zoom (perturbation). */
const render: Dict = {
  'gpu.mode': ['Режим вычислений 2D', '2D compute mode'],
  'gpu.mode.auto': ['Авто', 'Auto'],
  'gpu.mode.cpu': ['CPU (сервер)', 'CPU (server)'],
  'gpu.mode.gpu': ['GPU (браузер)', 'GPU (browser)'],
  'gpu.modeHint': [
    'GPU: escape-time семейства (Мандельброт, Жюлиа, Горящий корабль, Мультиброт, Мульти-Жюлиа, Трикорн, Феникс) считаются в браузере через WebGL в float32 по формулам сервера и окрашиваются той же палитрой. «Авто» выбирает GPU, только если WebGL доступен, семейство поддерживается и точности float32 достаточно; иначе — сервер. Экспорт, исследования и глубокий зум всегда считаются на сервере.',
    'GPU: escape-time families (Mandelbrot, Julia, Burning Ship, Multibrot, Multi-Julia, Tricorn, Phoenix) are computed in the browser with WebGL in float32 using the server formulas and coloured with the same palette. “Auto” picks the GPU only if WebGL is available, the family is supported and float32 precision is sufficient; otherwise the server is used. Exports, research and deep zoom are always computed on the server.'
  ],
  'gpu.available': ['WebGL в браузере', 'WebGL in this browser'],
  'gpu.none': ['недоступен', 'unavailable'],
  'gpu.engineGpu': ['GPU · {api}', 'GPU · {api}'],
  'gpu.engineCpu': ['CPU · сервер', 'CPU · server'],
  'gpu.reason.mode': ['выбран режим CPU', 'CPU mode selected'],
  'gpu.reason.family': ['семейство не поддерживается GPU', 'family not supported on the GPU'],
  'gpu.reason.histogram': ['гистограммная окраска считается на сервере', 'histogram colouring runs on the server'],
  'gpu.reason.precision': [
    'точности float32 недостаточно для этого масштаба',
    'float32 precision is insufficient at this zoom'
  ],
  'gpu.reason.deep': ['глубокий зум — perturbation на сервере', 'deep zoom — perturbation on the server'],
  'gpu.reason.nowebgl': ['WebGL недоступен', 'WebGL unavailable'],
  'gpu.reason.failed': ['GPU-рендер отключён после ошибки', 'GPU renderer disabled after an error'],
  'gpu.lowPrecision': ['GPU: float32 на пределе точности', 'GPU: float32 at its precision limit'],
  'gpu.failed': [
    'GPU-рендер недоступен ({why}) — переключено на CPU (сервер)',
    'GPU renderer unavailable ({why}) — switched to CPU (server)'
  ],
  'gpu.lost': ['контекст WebGL потерян', 'WebGL context lost'],
  'gpu.retry': ['Повторить GPU', 'Retry GPU'],

  'gpu.check.title': ['Проверка GPU против сервера', 'GPU vs server check'],
  'gpu.check.hint': [
    'Рендерит эталонные виды 1280×800 на GPU и запрашивает те же кадры у сервера; сравнивает класс выхода (номер итерации или «внутри») и цвет пикселей, измеряет время кадра. Сервер — эталон.',
    'Renders reference views at 1280×800 on the GPU and requests the same frames from the server; compares the escape class (iteration or “inside”) and pixel colours and measures frame times. The server is the reference.'
  ],
  'gpu.check.run': ['Запустить проверку', 'Run check'],
  'gpu.check.running': ['Проверка…', 'Checking…'],
  'gpu.check.view': ['Вид', 'View'],
  'gpu.check.class': ['Класс выхода совпал', 'Escape class equal'],
  'gpu.check.inside': ['Внутри/снаружи совпало', 'Inside/outside equal'],
  'gpu.check.rgbExact': ['Цвет точно', 'Colour exact'],
  'gpu.check.rgbNear': ['Цвет ±2', 'Colour ±2'],
  'gpu.check.gpuMs': ['GPU, мс', 'GPU, ms'],
  'gpu.check.cpuMs': ['Сервер: расчёт / запрос, мс', 'Server: compute / request, ms'],
  'gpu.check.copy': ['Копировать JSON', 'Copy JSON'],
  'gpu.check.noWebgl': ['WebGL недоступен — проверка невозможна', 'WebGL unavailable — the check cannot run'],

  'deep.badge': ['Глубокий режим (perturbation)', 'Deep mode (perturbation)'],
  'deep.badgeHint': [
    'Центр хранится десятичной строкой; сервер считает опорную орбиту с высокой точностью и отклонения пикселей в float64 (теория возмущений, ребейзинг Zhuoran).',
    'The centre is kept as a decimal string; the server computes a high-precision reference orbit and per-pixel deltas in float64 (perturbation theory, Zhuoran rebasing).'
  ],
  'deep.depth': ['глубина', 'depth'],
  'deep.limit': ['Достигнут предел глубины', 'Depth limit reached'],
  'deep.precisionOther': [
    'предел float64: глубокий зум доступен только для Мандельброта и Жюлиа',
    'float64 limit: deep zoom is available for Mandelbrot and Julia only'
  ]
};

export default render;
