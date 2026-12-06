import type { Dict } from '../index';

const shell: Dict = {
  'canvas.aria': [
    'Область визуализации фрактала: колесо — масштаб, перетаскивание — сдвиг, двойной щелчок — приближение, стрелки и +/− с клавиатуры',
    'Fractal viewport: wheel zooms, drag pans, double-click zooms in, arrows and +/− on the keyboard'
  ],
  'canvas.alt': ['Вычисленное изображение фрактала', 'Computed fractal image'],

  'export.title': ['Экспорт', 'Export'],
  'export.subtitle': [
    'Изображение рассчитывается на сервере заново в выбранном разрешении',
    'The image is recomputed on the server at the chosen resolution'
  ],
  'export.tabImage': ['Изображение', 'Image'],
  'export.tabData': ['Данные (JSON)', 'Data (JSON)'],
  'export.preset': ['Пресет размера', 'Size preset'],
  'export.format': ['Формат', 'Format'],
  'export.supersample': ['Сглаживание (суперсэмплинг)', 'Anti-aliasing (supersampling)'],
  'export.pixels': ['Вычисляемых пикселей', 'Computed pixels'],
  'export.size': ['Ориентировочный размер файла', 'Estimated file size'],
  'export.render': ['Рассчитать и скачать', 'Render and download'],
  'export.fmtPng': ['PNG (без потерь, с метаданными)', 'PNG (lossless, with metadata)'],
  'export.ssOff': ['1× (без сглаживания)', '1× (no anti-aliasing)'],
  'export.megapixels': ['{n} Мп / {max} Мп', '{n} MP / {max} MP'],
  'export.megabytes': ['≈ {n} МБ', '≈ {n} MB'],
  'export.done': ['Экспорт завершён — файл загружается', 'Export finished — downloading'],
  'export.tooBig': [
    'Превышен лимит сервера по числу пикселей или стороне изображения',
    'Server limit on pixels or image side exceeded'
  ],
  'export.note': [
    'Большие изображения считаются полосами с ограниченной памятью. PNG содержит параметры фрактала в метаданных (воспроизводимость).',
    'Large images are computed in bounded-memory tiles. PNG embeds the fractal parameters as metadata (reproducibility).'
  ],
  'export.params': ['Скачать параметры фрактала (JSON)', 'Download fractal parameters (JSON)'],
  'export.dataNote': [
    'JSON проекта содержит фрактал, палитры, формулы, закладки, эксперименты, найденные структуры и анимацию; формат версионирован (fractalforge.project.v2).',
    'The project JSON contains the fractal, palettes, formulas, bookmarks, experiments, discoveries and animation; the format is versioned (fractalforge.project.v2).'
  ],
  'export.csvHint': [
    'CSV с численными результатами доступен в Research Lab и Discovery.',
    'CSV with numeric results is available in Research Lab and Discovery.'
  ],

  'job.queued': ['в очереди', 'queued'],
  'job.running': ['выполняется', 'running'],
  'job.completed': ['завершено', 'completed'],
  'job.failed': ['ошибка', 'failed'],
  'job.cancelled': ['отменено', 'cancelled'],

  'projects.discardTitle': ['Несохранённые изменения', 'Unsaved changes'],
  'projects.discard': [
    'Текущий проект содержит несохранённые изменения. Продолжить без сохранения?',
    'The current project has unsaved changes. Continue without saving?'
  ],
  'projects.importFailed': ['Не удалось импортировать файл', 'Could not import the file'],
  'projects.importNote': [
    'Поддерживаются fractalforge.project.v2, проекты MVP (v1) и экспорт прототипа Base44 — старые форматы преобразуются автоматически. Повреждённые файлы отклоняются с описанием ошибки.',
    'Supported: fractalforge.project.v2, MVP projects (v1) and the Base44 prototype export — older formats are migrated automatically. Corrupted files are rejected with an explanation.'
  ],
  'projects.serverStore': [
    'Проекты хранятся локально на сервере FractalForge (папка data/projects)',
    'Projects are stored locally by the FractalForge server (data/projects)'
  ],
  'projects.none': ['Сохранённых проектов нет', 'No saved projects'],
  'projects.noneHint': [
    'Сохраните текущий проект через «Файл → Сохранить» (Ctrl+S).',
    'Save the current project via File → Save (Ctrl+S).'
  ]
};

export default shell;
