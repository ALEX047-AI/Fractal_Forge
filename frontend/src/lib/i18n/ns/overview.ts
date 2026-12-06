import type { Dict } from '../index';

const overview: Dict = {
  'ov.heroTitle': ['FractalForge — лаборатория фрактальной геометрии', 'FractalForge — a fractal geometry lab'],
  'ov.heroText': [
    'Точные вычисления на сервере, исследование размерности, поиск новых форм, 3D и анимация — в одном рабочем пространстве. На фоне — текущий вид вашего проекта.',
    'Exact server-side computation, dimension research, discovery of new forms, 3D and animation — in one workspace. The background shows the current view of your project.'
  ],
  'ov.continue': ['Продолжить работу', 'Continue'],
  'ov.notSaved': ['ещё не сохранён на сервере', 'not saved on the server yet'],
  'ov.bookmarks': ['Закладки проекта', 'Project bookmarks'],
  'ov.library': ['Сохранённые виды', 'Saved views'],
  'ov.openStudio': ['Открыть в студии', 'Open in Studio'],
  'ov.engine': ['Состояние движка', 'Engine status'],
  'ov.version': ['Версия', 'Version'],
  'ov.engineId': ['Движок', 'Engine'],
  'ov.jit': ['Ускорение', 'Acceleration'],
  'ov.jitOn': ['Numba JIT', 'Numba JIT'],
  'ov.jitOff': ['NumPy (резерв)', 'NumPy fallback'],
  'ov.jitHint': [
    'Numba недоступна: используется векторизованный NumPy — результаты те же, вычисления медленнее.',
    'Numba is unavailable: vectorised NumPy is used — same results, slower computation.'
  ],
  'ov.ffmpegOn': ['есть · экспорт MP4', 'yes · MP4 export'],
  'ov.ffmpegOff': ['нет · GIF/ZIP', 'no · GIF/ZIP'],
  'ov.families': ['Семейств фракталов', 'Fractal families'],
  'ov.palettes': ['Палитр', 'Palettes'],
  'ov.shapes3d': ['3D-форм', '3D shapes'],
  'ov.cpuNote': ['Вычисления на CPU, float64', 'CPU computation, float64'],
  'ov.workflows': ['Рабочие процессы', 'Workflows'],
  'ov.wf.studio': [
    'Интерактивное построение и раскраска 2D-фракталов',
    'Interactive rendering and colouring of 2D fractals'
  ],
  'ov.wf.formula': [
    'Свои итерационные формулы с проверкой синтаксиса',
    'Your own iteration formulas with syntax checking'
  ],
  'ov.wf.research': [
    'Box-counting, серии разрешений, сравнение, CSV',
    'Box-counting, resolution series, comparison, CSV'
  ],
  'ov.wf.discovery': [
    'Автоматический поиск интересных областей и параметров',
    'Automatic search for interesting regions and parameters'
  ],
  'ov.wf.studio3d': ['Мандельбульб и губка Менгера (ray marching)', 'Mandelbulb and Menger sponge (ray marching)'],
  'ov.wf.animation': ['Ключевые кадры, полёты и экспорт видео', 'Keyframes, fly-throughs and video export'],
  'ov.wf.learning': ['Интерактивные уроки на реальном движке', 'Interactive lessons on the real engine'],
  'ov.recent': ['Проекты на сервере', 'Server projects'],
  'ov.allProjects': ['Все проекты…', 'All projects…'],
  'ov.current': ['текущий', 'current'],
  'ov.featured': ['Избранные виды галереи', 'Featured gallery views'],
  'ov.presetCount': ['{n} пресетов', '{n} presets']
};

export default overview;
