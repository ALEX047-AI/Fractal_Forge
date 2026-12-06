import type { Dict } from '../index';

const animation: Dict = {
  'anim.title': ['Студия анимации', 'Animation Studio'],
  'anim.keysShort': ['ключ.', 'keys'],
  'anim.add': ['Ключ из студии', 'Key from Studio'],
  'anim.addHint': [
    'Добавить ключевой кадр в позиции плейхеда с текущим состоянием Фрактальной студии',
    'Add a keyframe at the playhead with the current Fractal Studio state'
  ],
  'anim.added': ['Ключевой кадр добавлен: {time} с', 'Keyframe added at {time} s'],
  'anim.updated': ['Ключевой кадр обновлён из студии', 'Keyframe updated from the Studio'],
  'anim.applied': ['Состояние ключевого кадра загружено в студию', 'Keyframe state loaded into the Studio'],
  'anim.conflict': [
    'На этом кадре уже есть ключ — два ключа не могут иметь одинаковое время',
    'This frame already has a key — two keyframes cannot share the same time'
  ],
  'anim.limitKeys': ['Достигнут предел: 64 ключевых кадра', 'Limit reached: 64 keyframes'],
  'anim.outOfRange': ['Время ключа должно быть в диапазоне 0–600 с', 'Keyframe time must be within 0–600 s'],
  'anim.replace': ['Заменить', 'Replace'],
  'anim.replaceTitle': ['Ключ уже существует', 'Keyframe exists'],
  'anim.replaceMsg': [
    'На {time} с уже есть ключевой кадр. Заменить его текущим состоянием студии?',
    'There is already a keyframe at {time} s. Replace it with the current Studio state?'
  ],
  'anim.deleteTitle': ['Удалить ключевой кадр', 'Delete keyframe'],
  'anim.deleteMsg': ['Удалить ключевой кадр на {time} с?', 'Delete the keyframe at {time} s?'],
  'anim.dive': ['Погружение ×1000', 'Zoom dive ×1000'],
  'anim.diveHint': [
    'Два ключа из текущего вида студии: span → span/1000 с тем же центром, на всю длительность',
    'Two keys from the current Studio view: span → span/1000 with the same centre over the whole duration'
  ],
  'anim.diveTitle': ['Погружение', 'Zoom dive'],
  'anim.diveReplace': [
    'Заменить существующие ключевые кадры ({n}) погружением из текущего вида?',
    'Replace the existing keyframes ({n}) with a zoom dive from the current view?'
  ],
  'anim.diveCreated': ['Создано погружение: 2 ключевых кадра', 'Zoom dive created: 2 keyframes'],
  'anim.diveTooDeep': [
    'Текущий вид уже слишком глубокий: span/1000 выходит за предел точности float64',
    'The current view is already too deep: span/1000 exceeds the float64 precision limit'
  ],
  'anim.diveTooShort': [
    'Анимация короче двух кадров — увеличьте длительность',
    'The animation is shorter than two frames — increase the duration'
  ],
  'anim.previewRes': ['Превью', 'Preview'],
  'anim.previewFps': ['кадр/с', 'fps'],
  'anim.atPlayhead': ['На плейхеде', 'At playhead'],
  'anim.buffering': ['буферизация…', 'buffering…'],
  'anim.duration': ['Длительность, с', 'Duration, s'],
  'anim.fps': ['Кадр/с', 'FPS'],
  'anim.frame': ['кадр', 'frame'],
  'anim.framesTotal': ['{n} кадров', '{n} frames'],
  'anim.tooManyFrames': ['Слишком много кадров: лимит сервера {max}', 'Too many frames: the server limit is {max}'],
  'anim.playhead': ['Плейхед', 'Playhead'],
  'anim.beyond': ['За пределами длительности — не попадает в экспорт', 'Beyond the duration — not exported'],
  'anim.seekTo': ['Перейти к', 'Go to'],
  'anim.thumbs': ['Миниатюры по времени', 'Thumbnails over time'],
  'anim.timelineHint': [
    'Двойной щелчок по дорожке ключей добавляет ключевой кадр из текущего состояния студии.',
    'Double-click the key lane to add a keyframe from the current Studio state.'
  ],
  'anim.timeline.aria': ['Временная шкала: Delete удаляет выбранный ключ', 'Timeline: Delete removes the selected key'],
  'anim.kfAria': ['Ключевой кадр {n}, {time} с', 'Keyframe {n}, {time} s'],
  'anim.lane.keys': ['Ключи', 'Keys'],
  'anim.lane.keysHint': [
    'Щелчок — плейхед, двойной щелчок — новый ключ, перетаскивание ромба — сдвиг по времени (с привязкой к кадрам)',
    'Click — playhead, double-click — new key, drag a diamond — move in time (snapped to frames)'
  ],
  'anim.lane.zoom': ['Масштаб', 'Zoom'],
  'anim.lane.zoomHint': [
    'log10 увеличения во времени (геометрическая интерполяция span, как на сервере)',
    'log10 of magnification over time (geometric span interpolation, as on the server)'
  ],

  'anim.tr.start': ['В начало (Home)', 'To start (Home)'],
  'anim.tr.end': ['В конец (End)', 'To end (End)'],
  'anim.tr.prevFrame': ['Кадр назад (←)', 'Previous frame (←)'],
  'anim.tr.nextFrame': ['Кадр вперёд (→)', 'Next frame (→)'],
  'anim.tr.prevKey': ['Предыдущий ключ', 'Previous key'],
  'anim.tr.nextKey': ['Следующий ключ', 'Next key'],
  'anim.tr.stop': ['Стоп (в начало)', 'Stop (to start)'],
  'anim.tr.loop': ['Зациклить воспроизведение', 'Loop playback'],
  'anim.tr.timecode': ['Таймкод м:сс:кадр', 'Timecode m:ss:frame'],

  'anim.preview.alt': ['Кадр анимации, t = {time}', 'Animation frame, t = {time}'],
  'anim.preview.rendering': ['расчёт t = {time}', 'rendering t = {time}'],
  'anim.preview.error': ['Ошибка расчёта кадра', 'Frame render error'],

  'anim.empty.title': ['Ключевых кадров пока нет', 'No keyframes yet'],
  'anim.empty.desc': [
    'Настройте вид во Фрактальной студии и добавьте его как ключевой кадр, или создайте погружение из текущего вида одной кнопкой.',
    'Set up a view in the Fractal Studio and add it as a keyframe, or create a zoom dive from the current view with one click.'
  ],
  'anim.empty.add': ['Добавить ключ из студии', 'Add key from Studio'],
  'anim.empty.studio': ['Открыть студию', 'Open Studio'],

  'anim.tab.keyframe': ['Ключевой кадр', 'Keyframe'],
  'anim.tab.export': ['Экспорт', 'Export'],
  'anim.kf.title': ['Выбранный ключ', 'Selected key'],
  'anim.kf.none': [
    'Выберите ромб на временной шкале или ключ в списке ниже.',
    'Select a diamond on the timeline or a key in the list below.'
  ],
  'anim.kf.thumb': ['Миниатюра ключевого кадра', 'Keyframe thumbnail'],
  'anim.kf.time': ['Время, с (привязка к кадрам)', 'Time, s (snapped to frames)'],
  'anim.kf.easing': ['Интерполяция к этому ключу', 'Easing into this key'],
  'anim.kf.easingNote': [
    'Кривая задаёт ход изменения на отрезке от предыдущего ключа к этому.',
    'The curve shapes the change over the segment from the previous key to this one.'
  ],
  'anim.kf.easingFirst': [
    'Для первого ключа интерполяция не используется — до него состояние постоянно.',
    'Easing is not used for the first key — the state is constant before it.'
  ],
  'anim.kf.apply': ['В студию', 'To Studio'],
  'anim.kf.applyHint': [
    'Загрузить состояние ключа во Фрактальную студию',
    'Load the key state into the Fractal Studio'
  ],
  'anim.kf.update': ['Из студии', 'From Studio'],
  'anim.kf.updateHint': [
    'Заменить состояние ключа текущим состоянием студии',
    'Replace the key state with the current Studio state'
  ],
  'anim.kf.delete': ['Удалить ключ', 'Delete key'],
  'anim.kf.list': ['Все ключевые кадры', 'All keyframes'],
  'anim.kf.listEmpty': ['Список пуст', 'The list is empty'],
  'anim.p.fractal': ['фрактал', 'fractal'],
  'anim.p.center': ['центр', 'centre'],
  'anim.p.span': ['span', 'span'],
  'anim.p.iter': ['итерации', 'iterations'],
  'anim.p.rotation': ['поворот', 'rotation'],

  'anim.easing.linear': ['линейно', 'linear'],
  'anim.easing.ease-in': ['разгон', 'ease in'],
  'anim.easing.ease-out': ['торможение', 'ease out'],
  'anim.easing.ease-in-out': ['плавно', 'ease in-out'],
  'anim.easing.hold': ['удержание', 'hold'],
  'anim.easingHint.linear': ['Равномерно: u', 'Uniform: u'],
  'anim.easingHint.ease-in': ['Медленный старт: u²', 'Slow start: u²'],
  'anim.easingHint.ease-out': ['Медленный финиш: 1 − (1 − u)²', 'Slow finish: 1 − (1 − u)²'],
  'anim.easingHint.ease-in-out': ['Плавно с обеих сторон: u²(3 − 2u)', 'Smooth on both ends: u²(3 − 2u)'],
  'anim.easingHint.hold': [
    'Удерживать предыдущее состояние и переключиться в момент ключа',
    'Hold the previous state and switch at the key'
  ],

  'anim.exp.title': ['Экспорт анимации', 'Animation export'],
  'anim.exp.format': ['Формат', 'Format'],
  'anim.exp.zip': ['ZIP — последовательность PNG', 'ZIP — PNG sequence'],
  'anim.exp.noMp4': [
    'MP4 недоступен: FFmpeg не найден на сервере',
    'MP4 unavailable: FFmpeg was not found on the server'
  ],
  'anim.exp.resolution': ['Разрешение', 'Resolution'],
  'anim.exp.supersample': ['Сглаживание', 'Anti-aliasing'],
  'anim.exp.ssOff': ['без сглаживания', 'off'],
  'anim.exp.ssOn': ['в 4 раза дольше', '4× slower'],
  'anim.exp.frames': ['Кадров', 'Frames'],
  'anim.exp.length': ['Длительность', 'Length'],
  'anim.exp.pixels': ['Вычисляемых пикселей', 'Computed pixels'],
  'anim.exp.gifHeavy': [
    'GIF такого объёма будет большим и долгим; для длинных роликов выберите MP4 или ZIP',
    'A GIF this large will be big and slow; use MP4 or ZIP for long clips'
  ],
  'anim.exp.noKeys': ['Нет ключевых кадров', 'No keyframes'],
  'anim.exp.dupTimes': [
    'Есть ключевые кадры с одинаковым временем — сервер их отклонит',
    'Some keyframes share the same time — the server would reject them'
  ],
  'anim.exp.start': ['Рассчитать анимацию', 'Render animation'],
  'anim.exp.done': ['Анимация рассчитана — файл готов к загрузке', 'Animation rendered — the file is ready'],
  'anim.exp.note': [
    'Кадры считаются на сервере в фоне по сетке t = i / fps (i = 0 … N−1); задачу можно остановить в любой момент.',
    'Frames are computed on the server in the background on the grid t = i / fps (i = 0 … N−1); the job can be stopped at any time.'
  ]
};

export default animation;
