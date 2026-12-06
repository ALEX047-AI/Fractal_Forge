import type { Dict } from '../index';

const settings: Dict = {
  'set.subtitle': [
    'Интерфейс, параметры вычислений по умолчанию и сведения о сервере',
    'Interface, default computation parameters and server information'
  ],
  'set.interface': ['Интерфейс', 'Interface'],
  'set.customAccent': ['Свой цвет акцента', 'Custom accent colour'],
  'set.reducedMotion': ['Меньше анимации', 'Reduced motion'],
  'set.reducedMotionHint': [
    'Отключает переходы и анимации интерфейса',
    'Disables interface transitions and animations'
  ],
  'set.showAxes': ['Оси координат в студии', 'Coordinate axes in the Studio'],
  'set.showAxesHint': ['Пунктирные оси Re/Im поверх изображения', 'Dashed Re/Im axes over the image'],
  'set.rendering': ['Вычисления', 'Computation'],
  'set.previewScale': ['Масштаб быстрого предпросмотра', 'Progressive preview scale'],
  'set.previewScaleHint': [
    'Доля разрешения первого (грубого) прохода перед полным изображением. Меньше — быстрее отклик, грубее первый кадр.',
    'Resolution fraction of the first (coarse) pass before the full image. Lower — faster feedback, coarser first frame.'
  ],
  'set.supersample': ['Сглаживание в студии по умолчанию', 'Default Studio supersampling'],
  'set.supersampleHint': [
    'Число выборок на пиксель по каждой оси (n² вычислений). Используется студией при открытии.',
    'Samples per pixel along each axis (n² evaluations). Used by the Studio when it opens.'
  ],
  'set.exportSize': ['Размер экспорта по умолчанию', 'Default export size'],
  'set.exportLimit': ['лимит сервера {mp} МП, сторона ≤ {side} px', 'server limit {mp} MP, side ≤ {side} px'],
  'set.exportTooBig': ['Размер превышает лимит сервера', 'The size exceeds the server limit'],
  'set.storage': ['Сохранение и данные браузера', 'Saving and browser data'],
  'set.autosave': ['Автосохранение', 'Autosave'],
  'set.autosaveHint': [
    'Изменения проекта записываются в слот автосохранения на сервере через 4 с после правки. Локальная копия в браузере сохраняется всегда.',
    'Project changes are written to the server autosave slot 4 s after an edit. The local browser copy is always kept.'
  ],
  'set.localUsed': ['Занято в localStorage', 'localStorage used'],
  'set.localKeys': ['Ключи', 'Keys'],
  'set.storageUnavailable': ['недоступно', 'unavailable'],
  'set.clear': ['Очистить локальное состояние браузера', 'Clear local browser state'],
  'set.refresh': ['Обновить', 'Refresh'],
  'set.clearTitle': ['Очистить локальное состояние?', 'Clear local browser state?'],
  'set.clearMessage': [
    'Будут удалены настройки, текущее несохранённое состояние и прогресс обучения в этом браузере, затем страница перезагрузится. Проекты и библиотека на сервере не удаляются; при следующем запуске может быть восстановлено серверное автосохранение.',
    'Settings, the current unsaved state and learning progress in this browser will be removed, then the page reloads. Projects and the library on the server are not deleted; the server autosave may be restored on the next start.'
  ],
  'set.clearConfirm': ['Очистить и перезагрузить', 'Clear and reload'],
  'set.clearHint': [
    'Удаляются ключи «{key}» и другие ключи fractalforge.* этого браузера. Серверные проекты, палитры, формулы и избранное остаются.',
    'Removes “{key}” and other fractalforge.* keys of this browser. Server projects, palettes, formulas and favourites are kept.'
  ],
  'set.engine': ['Сервер вычислений', 'Computation server'],
  'set.appVersion': ['Версия интерфейса', 'UI version'],
  'set.serverVersion': ['Версия сервера', 'Server version'],
  'set.engineId': ['Движок', 'Engine'],
  'set.jitOn': ['Numba JIT активен', 'Numba JIT active'],
  'set.jitOff': ['резервный режим NumPy', 'NumPy fallback'],
  'set.ffmpegOn': ['доступен — экспорт MP4', 'available — MP4 export'],
  'set.ffmpegOff': ['не найден — только GIF/ZIP', 'not found — GIF/ZIP only'],
  'set.animFormats': ['Форматы анимации', 'Animation formats'],
  'set.limRender': ['Макс. пикселей (интерактив)', 'Max pixels (interactive)'],
  'set.limExport': ['Макс. пикселей (экспорт)', 'Max pixels (export)'],
  'set.limSide': ['Макс. сторона изображения', 'Max image side'],
  'set.limIter': ['Макс. итераций', 'Max iterations'],
  'set.lim3d': ['Макс. пикселей 3D', 'Max 3D pixels'],
  'set.limFrames': ['Макс. кадров анимации', 'Max animation frames'],
  'set.about': ['О программе', 'About'],
  'set.aboutText': [
    'Исследовательское приложение для построения, анализа и изучения фракталов: вычисления выполняются локальным сервером (Python, NumPy/Numba), интерфейс — React.',
    'A research application for rendering, analysing and studying fractals: computations run on a local server (Python, NumPy/Numba), the interface is built with React.'
  ],
  'set.participants': ['Участники проекта', 'Project participants'],
  'set.attribution': [
    'Визуальный дизайн интерфейса основан на утверждённом дизайне Base44; математика и вычисления реализованы заново в движке FractalForge.',
    'The interface visual design is based on the approved Base44 design; the mathematics and computations are implemented anew in the FractalForge engine.'
  ]
};

export default settings;
