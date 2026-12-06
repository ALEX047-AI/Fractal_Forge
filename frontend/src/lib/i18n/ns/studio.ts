import type { Dict } from '../index';

const studio: Dict = {
  'studio.inspector': ['Параметры', 'Parameters'],
  'studio.type': ['Тип фрактала', 'Fractal type'],
  'studio.groupEscape': ['Escape-time', 'Escape-time'],
  'studio.groupOther': ['Ньютон · Ляпунов · формула', 'Newton · Lyapunov · formula'],
  'studio.groupGeometric': ['Геометрические и IFS', 'Geometric & IFS'],
  'studio.params': ['Математические параметры', 'Mathematical parameters'],
  'studio.resetParams': ['По умолчанию', 'Defaults'],
  'studio.formulaMode': ['Режим', 'Mode'],
  'studio.editFormula': ['Редактировать в Formula Lab', 'Edit in Formula Lab'],
  'studio.smooth': ['Сглаженное окрашивание', 'Smooth colouring'],
  'studio.geometricNote': [
    'Глубина рекурсии ограничивается разрешением: уровни мельче пикселя не отображаются (см. docs/MATHEMATICS.md).',
    'Recursion depth is limited by resolution: sub-pixel levels are not drawn (see docs/MATHEMATICS.md).'
  ],
  'studio.view': ['Область просмотра', 'Viewport'],
  'studio.centerX': ['Центр Re', 'Centre Re'],
  'studio.centerY': ['Центр Im', 'Centre Im'],
  'studio.span': ['Ширина области', 'View width'],
  'studio.zoom': ['Увеличение', 'Zoom'],
  'studio.rotation': ['Поворот', 'Rotation'],
  'studio.coloring': ['Окрашивание', 'Colouring'],
  'studio.openPalette': ['Редактор палитр', 'Palette editor'],
  'studio.customStops': ['Пользовательский градиент', 'Custom gradient'],
  'studio.colorMode': ['Режим окраски', 'Colour mode'],
  'studio.interp': ['Переходы', 'Transitions'],
  'studio.density': ['Плотность цвета', 'Colour density'],
  'studio.offset': ['Сдвиг палитры', 'Palette offset'],
  'studio.contrast': ['Контраст', 'Contrast'],
  'studio.invert': ['Инверсия', 'Invert'],
  'studio.interior': ['Внутренняя область', 'Interior'],
  'studio.background': ['Фон', 'Background'],
  'studio.rendering': ['Отрисовка', 'Rendering'],
  'studio.supersample': ['Сглаживание (суперсэмплинг)', 'Anti-aliasing (supersampling)'],
  'studio.ss1': ['1× — без сглаживания', '1× — none'],
  'studio.progressiveNote': [
    'Прогрессивная отрисовка: сначала ¼ разрешения, затем полное. Устаревшие запросы отменяются на сервере.',
    'Progressive rendering: ¼ resolution first, then full. Stale requests are cancelled on the server.'
  ],
  'studio.saveGallery': ['В галерею', 'To gallery'],
  'studio.bookmark': ['Закладка', 'Bookmark'],
  'studio.bookmarkSaved': ['Область сохранена в закладки проекта', 'Region saved to project bookmarks'],
  'studio.bookmarks': ['Интересные области', 'Saved regions'],
  'studio.history': ['История', 'History'],
  'studio.noBookmarks': ['Нет сохранённых областей', 'No saved regions'],
  'studio.noBookmarksHint': [
    'Нажмите «Закладка» или клавишу B, чтобы запомнить текущий вид.',
    'Press “Bookmark” or B to remember the current view.'
  ],
  'studio.goTo': ['Перейти к области', 'Go to region'],
  'studio.rename': ['Переименовать', 'Rename'],
  'studio.historyInfo': [
    'Шагов в истории: {n}. Отмена и повтор охватывают параметры фрактала, вид и окраску.',
    'History steps: {n}. Undo/redo cover fractal parameters, view and colouring.'
  ],
  'studio.historyHint': [
    'Горячие клавиши: Ctrl+Z / Ctrl+Y, 0 — сброс вида, F — полный экран, B — закладка, +/− и стрелки — навигация на холсте.',
    'Shortcuts: Ctrl+Z / Ctrl+Y, 0 — reset view, F — fullscreen, B — bookmark, +/− and arrows — canvas navigation.'
  ],
  'studio.resetView': ['Сбросить вид (0)', 'Reset view (0)'],
  'studio.axes': ['Оси координат', 'Coordinate axes'],
  'studio.coords': ['Координаты курсора', 'Cursor coordinates'],
  'studio.insideFraction': ['Не покинули область', 'Bounded']
};

export default studio;
