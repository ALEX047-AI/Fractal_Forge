import type { Dict } from '../index';

/** Palette Studio strings (prefix `pstu.`). */
const palette: Dict = {
  'pstu.presets': ['Палитры', 'Palettes'],
  'pstu.builtin': ['Встроенные', 'Built-in'],
  'pstu.custom': ['Мои палитры', 'My palettes'],
  'pstu.customTag': ['своя', 'custom'],
  'pstu.noCustom': [
    'Сохранённых палитр пока нет. Отредактируйте градиент и нажмите «Сохранить как новую».',
    'No saved palettes yet. Edit the gradient and press “Save as new”.'
  ],
  'pstu.loadPalette': ['Загрузить «{name}» в редактор', 'Load “{name}” into the editor'],
  'pstu.inProject': ['в проекте', 'in project'],
  'pstu.discardTitle': ['Отменить правки градиента?', 'Discard gradient edits?'],
  'pstu.discardMsg': [
    'Несохранённые изменения в редакторе будут заменены палитрой «{name}».',
    'Unsaved editor changes will be replaced by the palette “{name}”.'
  ],
  'pstu.discard': ['Заменить', 'Replace'],
  'pstu.deleteTitle': ['Удалить палитру «{name}»?', 'Delete palette “{name}”?'],
  'pstu.deleted': ['Палитра удалена', 'Palette deleted'],

  'pstu.gradient': ['Градиент', 'Gradient'],
  'pstu.barHint': [
    'Щелчок по полосе — новая точка с цветом в этом месте; перетаскивайте маркеры. ←/→ сдвигают выбранную точку, Delete удаляет.',
    'Click the bar to add a stop with the colour shown there; drag the markers. ←/→ move the selected stop, Delete removes it.'
  ],
  'pstu.stopAria': ['Цветовая точка {n}: {color}', 'Colour stop {n}: {color}'],
  'pstu.maxStops': ['Достигнут предел: {max} точек', 'Limit reached: {max} stops'],
  'pstu.minStops': ['Палитра должна содержать не менее двух точек', 'A palette needs at least two stops'],
  'pstu.stopsCount': ['{n} точек', '{n} stops'],
  'pstu.interpolation': ['Интерполяция', 'Interpolation'],
  'pstu.interp.linear': ['Линейная', 'Linear'],
  'pstu.interp.smooth': ['Сглаженная', 'Smooth'],
  'pstu.interp.step': ['Ступенчатая', 'Step'],
  'pstu.reverse': ['Обратить', 'Reverse'],
  'pstu.reverseHint': ['Отразить градиент: позиция p → 1 − p', 'Mirror the gradient: position p → 1 − p'],
  'pstu.distribute': ['Равномерно', 'Distribute'],
  'pstu.distributeHint': ['Расставить точки на равных расстояниях', 'Space the stops evenly'],
  'pstu.revert': ['Из проекта', 'From project'],
  'pstu.revertHint': [
    'Загрузить в редактор раскраску текущего проекта',
    'Load the current project colouring into the editor'
  ],
  'pstu.apply': ['Применить к проекту', 'Apply to project'],
  'pstu.applyHint': [
    'Записать градиент и параметры раскраски в текущий проект (можно отменить Ctrl+Z)',
    'Write the gradient and colouring settings into the current project (undo with Ctrl+Z)'
  ],
  'pstu.applied': ['Палитра применена к проекту', 'Palette applied to the project'],
  'pstu.upToDate': ['Совпадает с проектом', 'Matches the project'],
  'pstu.pending': ['Не применено', 'Not applied'],
  'pstu.nothingToApply': ['Изменений относительно проекта нет', 'No changes relative to the project'],

  'pstu.selectedStop': ['Выбранная точка', 'Selected stop'],
  'pstu.color': ['Цвет', 'Colour'],
  'pstu.hex': ['HEX', 'HEX'],
  'pstu.hexInvalid': ['Ожидается #RRGGBB или #RGB', 'Expected #RRGGBB or #RGB'],
  'pstu.position': ['Позиция (0…1)', 'Position (0…1)'],
  'pstu.addStop': ['Добавить', 'Add'],
  'pstu.addStopHint': [
    'Добавить точку посередине между выбранной и следующей',
    'Add a stop halfway between the selected one and the next'
  ],
  'pstu.deleteStop': ['Удалить', 'Delete'],
  'pstu.stopsList': ['Точки градиента', 'Gradient stops'],

  'pstu.coloring': ['Раскраска', 'Colouring'],
  'pstu.colorMode': ['Режим', 'Mode'],
  'pstu.mode.cyclic': ['Циклический', 'Cyclic'],
  'pstu.mode.normalized': ['Нормированный', 'Normalized'],
  'pstu.mode.log': ['Логарифмический', 'Logarithmic'],
  'pstu.mode.histogram': ['Гистограммный', 'Histogram'],
  'pstu.modeHint.cyclic': [
    'Палитра повторяется вдоль сглаженного числа итераций',
    'The palette repeats along the smoothed iteration count'
  ],
  'pstu.modeHint.normalized': [
    'Итерации делятся на максимум: один проход палитры',
    'Iterations divided by the maximum: a single pass through the palette'
  ],
  'pstu.modeHint.log': [
    'Логарифм итераций: больше деталей у границы',
    'Logarithm of iterations: more detail near the boundary'
  ],
  'pstu.modeHint.histogram': [
    'Выравнивание гистограммы: цвета распределены по площади равномерно',
    'Histogram equalisation: colours spread evenly by area'
  ],
  'pstu.density': ['Плотность', 'Density'],
  'pstu.offset': ['Сдвиг', 'Offset'],
  'pstu.contrast': ['Контраст (γ)', 'Contrast (γ)'],
  'pstu.invert': ['Инвертировать отображение (t → 1 − t)', 'Invert mapping (t → 1 − t)'],
  'pstu.interior': ['Цвет внутренней области', 'Interior colour'],

  'pstu.library': ['Сохранение и файлы', 'Save & files'],
  'pstu.name': ['Название', 'Name'],
  'pstu.nameRequired': ['Введите название (до 80 символов)', 'Enter a name (up to 80 characters)'],
  'pstu.saveNew': ['Сохранить как новую', 'Save as new'],
  'pstu.update': ['Обновить «{name}»', 'Update “{name}”'],
  'pstu.updateHint': ['Перезаписать сохранённую палитру', 'Overwrite the saved palette'],
  'pstu.serverValidates': [
    'Палитра проверяется сервером: 2–64 точки, позиции 0–1, цвета #RRGGBB.',
    'The server validates palettes: 2–64 stops, positions 0–1, colours #RRGGBB.'
  ],
  'pstu.importJson': ['Импорт JSON', 'Import JSON'],
  'pstu.exportJson': ['Экспорт JSON', 'Export JSON'],
  'pstu.imported': ['Палитра импортирована в редактор', 'Palette imported into the editor'],
  'pstu.importFailed': ['Файл палитры не прошёл проверку', 'The palette file failed validation'],
  'pstu.importFormat': [
    'Формат: {"name": "…", "interpolation": "linear|smooth|step", "stops": [{"pos": 0, "color": "#000000"}, …]}',
    'Format: {"name": "…", "interpolation": "linear|smooth|step", "stops": [{"pos": 0, "color": "#000000"}, …]}'
  ],
  'pstu.copySuffix': ['копия', 'copy'],

  'pstu.err.json': ['Файл не является корректным JSON', 'The file is not valid JSON'],
  'pstu.err.notObject': [
    'Ожидается JSON-объект {name?, stops, interpolation?}',
    'Expected a JSON object {name?, stops, interpolation?}'
  ],
  'pstu.err.noStops': ['Нет массива stops', 'Missing "stops" array'],
  'pstu.err.tooFew': ['Нужно не менее двух точек', 'At least two stops are required'],
  'pstu.err.tooMany': ['Не более {max} точек', 'At most {max} stops'],
  'pstu.err.stopShape': ['Точка {n}: ожидается объект {pos, color}', 'Stop {n}: expected an object {pos, color}'],
  'pstu.err.pos': [
    'Точка {n}: позиция «{value}» должна быть числом от 0 до 1',
    'Stop {n}: position “{value}” must be a number between 0 and 1'
  ],
  'pstu.err.color': [
    'Точка {n}: цвет «{value}» должен быть в формате #RRGGBB',
    'Stop {n}: colour “{value}” must be #RRGGBB'
  ],
  'pstu.err.interp': [
    'Неизвестная интерполяция «{value}» (linear, smooth, step)',
    'Unknown interpolation “{value}” (linear, smooth, step)'
  ],
  'pstu.err.name': ['Поле name должно быть строкой', 'The "name" field must be a string'],
  'pstu.err.nameLong': ['Название длиннее 80 символов', 'The name is longer than 80 characters'],

  'pstu.preview': ['Предпросмотр', 'Live preview'],
  'pstu.previewHint': [
    'Текущий фрактал проекта с палитрой из редактора. Колесо — масштаб, перетаскивание — сдвиг (только в предпросмотре).',
    'The project fractal with the editor palette. Wheel zooms, drag pans (preview only).'
  ],
  'pstu.resetView': ['Вид проекта', 'Project view'],
  'pstu.resetViewHint': ['Вернуть предпросмотр к виду текущего проекта', 'Return the preview to the project view'],
  'pstu.juliaPreview': ['Множество Жюлиа · c = −0.8 + 0.156i', 'Julia set · c = −0.8 + 0.156i'],
  'pstu.renderedBy': [
    'Изображения раскрашивает сервер — так же, как при экспорте.',
    'Images are coloured by the server — exactly as in export.'
  ]
};

export default palette;
