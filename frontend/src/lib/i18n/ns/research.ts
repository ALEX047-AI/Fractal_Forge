import type { Dict } from '../index';

const research: Dict = {
  'research.engineHint': [
    'Версия вычислительного ядра (входит в конфигурацию каждого измерения)',
    'Computation engine version (part of every measurement configuration)'
  ],

  'research.tab.measure': ['Измерение', 'Measure'],
  'research.tab.image': ['Изображение', 'Image'],
  'research.tab.resolution': ['Разрешение', 'Resolution study'],
  'research.tab.sensitivity': ['Чувствительность', 'Sensitivity'],
  'research.tab.compare': ['Сравнение', 'Compare'],
  'research.tab.validation': ['Валидация', 'Validation'],
  'research.tab.experiments': ['Эксперименты', 'Experiments'],

  'research.cfg.object': ['Объект измерения', 'Measured object'],
  'research.cfg.raster': ['Растр и регрессия', 'Raster and regression'],
  'research.cfg.fit': ['Диапазон регрессии', 'Fit range'],
  'research.cfg.run': ['Запуск', 'Run'],

  'research.source': ['Источник', 'Source'],
  'research.source.studio': ['Текущее состояние студии', 'Current Studio state'],
  'research.source.defaults': ['параметры по умолчанию', 'defaults'],

  'research.target': ['Цель измерения', 'Target'],
  'research.target.set': ['Множество', 'Set'],
  'research.target.boundary': ['Граница', 'Boundary'],
  'research.target.exterior': ['Дополнение', 'Exterior'],
  'research.target.set.help': [
    'Бинарная маска — пиксели, принадлежащие множеству. Для escape-time фракталов это точки, не покинувшие радиус выхода за max_iter итераций (приближение сверху); для геометрических — закрашенные пиксели.',
    'Binary mask = pixels belonging to the set. For escape-time fractals these are points that did not escape within max_iter iterations (an over-approximation); for geometric fractals — the filled pixels.'
  ],
  'research.target.boundary.help': [
    'Бинарная маска — пиксели множества, у которых есть сосед из дополнения (растровая граница). Обычно именно граница имеет нетривиальную фрактальную размерность.',
    'Binary mask = set pixels that have a neighbour outside the set (raster boundary). Usually it is the boundary that has a non-trivial fractal dimension.'
  ],
  'research.target.exterior.help': [
    'Бинарная маска — пиксели, покинувшие область (дополнение множества в кадре). Полезно для контроля: заполненная область даёт оценку, близкую к 2.',
    'Binary mask = pixels that escaped (complement of the set within the frame). Useful as a control: a filled region gives an estimate close to 2.'
  ],

  'research.resolution': ['Разрешение растра', 'Raster resolution'],
  'research.fit.min': ['Мин. размер ячейки', 'Min box size'],
  'research.fit.max': ['Макс. размер ячейки', 'Max box size'],
  'research.fit.auto': ['авто', 'auto'],
  'research.fit.help': [
    'Размеры ячеек s: {list} px. Регрессия по s = {lo} … {hi} px, масштабов: {n}.',
    'Box sizes s: {list} px. Regression over s = {lo} … {hi} px, scales: {n}.'
  ],
  'research.fit.autoHelp': [
    '«Авто» = 2 … размер/8 px: ячейка 1 px искажена растеризацией, ячейки крупнее 1/8 кадра — конечным размером. Все масштабы остаются в таблице.',
    '“Auto” = 2 … size/8 px: the 1 px box is dominated by rasterisation, boxes above 1/8 of the frame by finite-size effects. All scales remain in the table.'
  ],
  'research.fit.order': [
    'Минимальный размер ячейки должен быть меньше максимального',
    'The minimum box size must be smaller than the maximum'
  ],
  'research.fit.tooFew': [
    'В выбранном диапазоне только {n} масштаб(а): для регрессии нужно не менее 3',
    'Only {n} scale(s) in the selected range: the regression needs at least 3'
  ],
  'research.offsets': ['Смещения сетки', 'Grid offsets'],
  'research.offsets.help': [
    'Для каждого размера ячейки сетка сдвигается k раз, берётся минимальное N(s). Уменьшает зависимость от расположения сетки, но увеличивает время.',
    'For each box size the grid is shifted k times and the minimal N(s) is used. Reduces grid-placement bias at the cost of time.'
  ],

  'research.run': ['Измерить', 'Measure'],
  'research.rerun': ['Измерить заново', 'Re-run'],
  'research.runStudy': ['Запустить исследование', 'Run study'],
  'research.measuring': [
    'Сервер строит поле, бинаризует и считает ячейки…',
    'The server computes the field, binarises it and counts boxes…'
  ],
  'research.cancelled': ['Измерение отменено', 'Measurement cancelled'],
  'research.stopHint': ['Остановить вычисление на сервере', 'Stop the computation on the server'],
  'research.notRunning': ['Нет выполняющихся вычислений', 'Nothing is running'],
  'research.submitting': ['отправка', 'submitting'],
  'research.jobCancelled': [
    'Задача остановлена; частичные результаты не показываются.',
    'The job was stopped; partial results are not shown.'
  ],
  'research.jobFailed': ['Задача завершилась с ошибкой', 'The job failed'],
  'research.error': ['Ошибка', 'Error'],

  'research.result': ['Результат измерения', 'Measurement result'],
  'research.stale': ['настройки изменены', 'settings changed'],
  'research.staleHint': [
    'Показан результат для предыдущей конфигурации. Запустите измерение заново, чтобы учесть изменения.',
    'The shown result belongs to the previous configuration. Re-run to apply the changes.'
  ],
  'research.dEstimate': ['Оценка D', 'D estimate'],
  'research.dEstimateHint': [
    'Наклон МНК-прямой log N(s) от log(1/s) — оценка размерности, а не точное значение',
    'OLS slope of log N(s) vs log(1/s) — an estimate of the dimension, not an exact value'
  ],
  'research.ci95': ['95% ДИ', '95% CI'],
  'research.stderr': ['Ст. ошибка наклона', 'Slope std. error'],
  'research.scalesUsed': ['Масштабов в регрессии', 'Scales in fit'],
  'research.scales': ['масштабов', 'scales'],
  'research.fill': ['Доля маски', 'Mask fill'],
  'research.reference': ['Теоретическое значение', 'Theoretical value'],
  'research.noReference': ['нет эталона', 'no reference'],
  'research.deviation': ['Отклонение', 'Deviation'],
  'research.refNote': ['Примечание к эталону', 'Reference note'],
  'research.method': ['Метод', 'Method'],
  'research.elapsed': ['Время', 'Time'],
  'research.hash': ['Хэш конфигурации', 'Config hash'],
  'research.hashHint': [
    'SHA-256 от полной конфигурации (параметры, растр, цель, диапазон, версия ядра). Одинаковый хэш — одинаковые условия измерения.',
    'SHA-256 of the full configuration (parameters, raster, target, fit range, engine version). Equal hash = identical measurement conditions.'
  ],
  'research.maskShape': ['Маска', 'Mask'],
  'research.warnings': ['Предупреждения метода', 'Method warnings'],
  'research.mask': ['Измеренная маска', 'Measured mask'],
  'research.maskCaption': [
    'Именно эта бинарная маска (белое — учитываемые пиксели) подаётся в box-counting. Превью уменьшено до 512 px.',
    'This exact binary mask (white = counted pixels) is fed to box-counting. Preview downscaled to 512 px.'
  ],
  'research.maskNotStored': [
    'Маска не хранится в сохранённом эксперименте (экономия места). Повторите измерение, чтобы увидеть её.',
    'The mask is not stored with saved experiments (to save space). Re-run to see it.'
  ],
  'research.loglog': ['График log N(s) — log(1/s)', 'log N(s) vs log(1/s)'],
  'research.table': ['Таблица масштабов', 'Scale table'],
  'research.col.box': ['Ячейка s, px', 'Box s, px'],
  'research.col.inFit': ['В регрессии', 'In fit'],
  'research.col.localSlope': ['Локальный наклон', 'Local slope'],
  'research.col.localSlopeHint': [
    'Наклон между соседними масштабами; его разброс показывает, насколько зависимость близка к степенной',
    'Slope between neighbouring scales; its spread shows how close the dependence is to a power law'
  ],
  'research.col.resolution': ['Разрешение', 'Resolution'],
  'research.col.status': ['Статус', 'Status'],
  'research.axis.logInvS': ['log(1/s)', 'log(1/s)'],
  'research.axis.logN': ['log N(s)', 'log N(s)'],
  'research.axis.resolution': ['Разрешение растра, px (лог. шкала)', 'Raster resolution, px (log scale)'],
  'research.axis.d': ['Оценка D', 'D estimate'],
  'research.chart.fit': ['МНК-прямая', 'OLS line'],
  'research.chart.inFit': ['точки в регрессии', 'points in fit'],
  'research.chart.outFit': ['вне диапазона регрессии', 'outside fit range'],
  'research.chart.loglogAria': ['Логарифмический график box-counting', 'Box-counting log-log plot'],

  'research.saveExp': ['Сохранить эксперимент', 'Save experiment'],
  'research.savedExp': ['Эксперимент сохранён в проекте', 'Experiment saved to the project'],
  'research.measure.emptyTitle': ['Измерение ещё не выполнено', 'No measurement yet'],
  'research.measure.emptyText': [
    'Выберите объект, цель и разрешение справа и запустите box-counting. Все вычисления выполняются на сервере.',
    'Choose the object, target and resolution on the right and run box-counting. All computation happens on the server.'
  ],

  'research.warn.fewScales': [
    'Мало масштабов в регрессии (< 5): доверительный интервал широк',
    'Few scales in the regression (< 5): the confidence interval is wide'
  ],
  'research.warn.lowR2': [
    'R² = {r2} < 0.99: зависимость log N от log(1/s) заметно нелинейна в выбранном диапазоне',
    'R² = {r2} < 0.99: log N vs log(1/s) is noticeably non-linear in the selected range'
  ],
  'research.warn.filled': [
    'Маска занимает большую долю площади: оценка отражает заполненную область, а не границу',
    'The mask covers a large share of the area: the estimate reflects a filled region rather than a boundary'
  ],
  'research.warn.lowRes': [
    'Низкое разрешение (< 256 px): оценка смещена из-за малого числа масштабов',
    'Low resolution (< 256 px): the estimate is biased by the small number of scales'
  ],
  'research.warn.escapeSet': [
    'Множество определено как «не покинули радиус за max_iter итераций» — это приближение сверху',
    'The set is defined as “did not escape within max_iter iterations” — an over-approximation'
  ],
  'research.warn.precision': [
    'Масштаб близок к пределу точности float64: структура может быть искажена',
    'The zoom is close to the float64 precision limit: the structure may be distorted'
  ],
  'research.warn.image': [
    'Для изображений результат — оценка размерности выбранной бинарной структуры; она зависит от порога, ROI и разрешения',
    'For images the result estimates the dimension of the chosen binary structure; it depends on threshold, ROI and resolution'
  ],

  'research.method.title': ['Методика и ограничения', 'Methodology and limitations'],
  'research.method.estimate': [
    'Box-counting даёт оценку размерности Минковского–Булигана: наклон МНК-прямой log N(s) от log(1/s) по выбранным масштабам. Это оценка, а не точное значение.',
    'Box-counting gives an estimate of the Minkowski–Bouligand dimension: the OLS slope of log N(s) vs log(1/s) over the selected scales. It is an estimate, not an exact value.'
  ],
  'research.method.depends': [
    'Результат зависит от разрешения растра, диапазона масштабов, бинаризации (что считается «множеством») и расположения сетки.',
    'The result depends on raster resolution, the scale range, binarisation (what counts as “the set”) and grid placement.'
  ],
  'research.method.escape': [
    'Для escape-time фракталов «множество» — точки, не покинувшие радиус выхода за max_iter итераций; при малом max_iter оно шире истинного.',
    'For escape-time fractals “the set” = points that did not escape within max_iter iterations; with small max_iter it is larger than the true set.'
  ],
  'research.method.ci': [
    '95% доверительный интервал отражает только разброс точек вокруг прямой (t-распределение), но не систематическое смещение от дискретизации.',
    'The 95% confidence interval reflects only the scatter around the line (t-distribution), not the systematic bias of discretisation.'
  ],
  'research.method.image': [
    'Для изображений результат зависит от порога бинаризации, инверсии, ROI и сжатия JPEG.',
    'For images the result depends on the binarisation threshold, inversion, ROI and JPEG compression.'
  ],
  'research.method.sensitivity': [
    'Изменение оценки при изменении параметра может отражать как изменение структуры, так и артефакты растра.',
    'A change of the estimate with the parameter can reflect both structural change and raster artefacts.'
  ],

  'research.image.file': ['Файл изображения', 'Image file'],
  'research.image.choose': ['Выбрать изображение PNG/JPEG', 'Choose a PNG/JPEG image'],
  'research.image.drop': ['Перетащите PNG/JPEG сюда или нажмите для выбора', 'Drop a PNG/JPEG here or click to choose'],
  'research.image.source': ['Загруженное изображение', 'Uploaded image'],
  'research.image.badType': ['Поддерживаются только PNG и JPEG', 'Only PNG and JPEG are supported'],
  'research.image.tooBig': [
    'Файл больше 16 МБ (лимит сервера по умолчанию)',
    'File exceeds 16 MB (default server limit)'
  ],
  'research.image.binarise': ['Бинаризация', 'Binarisation'],
  'research.image.autoThreshold': ['Автопорог (метод Оцу)', 'Automatic threshold (Otsu)'],
  'research.image.threshold': ['Порог яркости', 'Brightness threshold'],
  'research.image.invert': ['Инвертировать маску', 'Invert mask'],
  'research.image.binHelp': [
    'Изображение переводится в оттенки серого; по умолчанию структурой считаются пиксели темнее порога. Инверсия — для светлой структуры на тёмном фоне.',
    'The image is converted to greyscale; by default pixels darker than the threshold are the structure. Invert for a light structure on a dark background.'
  ],
  'research.image.targetSet': ['Структура (пиксели маски)', 'Structure (mask pixels)'],
  'research.image.targetBoundary': ['Граница структуры', 'Structure boundary'],
  'research.image.roi': ['Область интереса (ROI)', 'Region of interest (ROI)'],
  'research.image.roiPlaceholder': ['пусто — всё изображение', 'empty = whole image'],
  'research.image.roiInvalid': [
    'ROI: четыре целых числа x0,y0,x1,y1 с x1 > x0 и y1 > y0',
    'ROI: four integers x0,y0,x1,y1 with x1 > x0 and y1 > y0'
  ],
  'research.image.roiOutside': ['ROI выходит за пределы изображения {w}×{h}', 'ROI is outside the {w}×{h} image'],
  'research.image.needFile': ['Сначала выберите изображение', 'Choose an image first'],
  'research.image.sensitivity': [
    'Оценка для изображения чувствительна к порогу бинаризации, инверсии, выбору ROI, разрешению и артефактам сжатия. Проверьте устойчивость, изменив порог и ROI.',
    'The image estimate is sensitive to the binarisation threshold, inversion, ROI, resolution and compression artefacts. Check robustness by varying threshold and ROI.'
  ],
  'research.image.size': ['Размер (после ROI)', 'Size (after ROI)'],
  'research.image.detected': ['порог', 'threshold'],
  'research.image.expName': ['Изображение', 'Image'],
  'research.image.emptyTitle': ['Изображение не измерено', 'No image measured'],
  'research.image.emptyText': [
    'Загрузите PNG или JPEG, настройте бинаризацию и запустите измерение. Вы увидите итоговую маску, по которой считается размерность.',
    'Upload a PNG or JPEG, set up binarisation and run. You will see the exact mask the dimension is computed from.'
  ],

  'research.res.list': ['Разрешения', 'Resolutions'],
  'research.res.add': ['Добавить разрешение', 'Add resolution'],
  'research.res.addInvalid': [
    'Целое 64–4096, без повторов, не более 12 значений',
    'Integer 64–4096, unique, at most 12 values'
  ],
  'research.res.help': [
    'Один и тот же объект измеряется на квадратных растрах каждого размера с автоматическим диапазоном масштабов.',
    'The same object is measured on square rasters of each size with the automatic scale range.'
  ],
  'research.res.chart': ['Оценка D в зависимости от разрешения', 'D estimate vs resolution'],
  'research.res.note': [
    'Сходимость оценки с ростом разрешения — признак надёжности; систематический дрейф означает, что конечный растр смещает результат.',
    'Convergence with growing resolution indicates reliability; a systematic drift means the finite raster biases the result.'
  ],
  'research.res.emptyTitle': ['Исследование разрешения не запускалось', 'No resolution study yet'],
  'research.res.emptyText': [
    'Покажет, как оценка D и её доверительный интервал меняются с размером растра.',
    'Shows how the D estimate and its confidence interval change with raster size.'
  ],

  'research.sens.sweep': ['Перебор параметра', 'Parameter sweep'],
  'research.sens.parameter': ['Параметр', 'Parameter'],
  'research.sens.current': ['сейчас', 'now'],
  'research.sens.unused': [
    'Параметр {p} не используется семейством {f}: оценка, скорее всего, не изменится.',
    'Parameter {p} is not used by the {f} family: the estimate will most likely not change.'
  ],
  'research.sens.from': ['От', 'From'],
  'research.sens.to': ['До', 'To'],
  'research.sens.steps': ['Шагов', 'Steps'],
  'research.sens.valuesHint': [
    '{n} значений, равномерная сетка (целые параметры округляются, повторы удаляются)',
    '{n} values on a uniform grid (integer parameters are rounded, duplicates removed)'
  ],
  'research.sens.size': ['Растр, px', 'Raster, px'],
  'research.sens.sameBounds': ['Границы диапазона совпадают', 'Range bounds are equal'],
  'research.sens.tooFewValues': ['Нужно не менее двух различных значений', 'At least two distinct values are needed'],
  'research.sens.outOfRange': [
    'Значения вне допустимого диапазона {lo} … {hi}',
    'Values outside the allowed range {lo} … {hi}'
  ],
  'research.sens.chart': ['Оценка D в зависимости от {p}', 'D estimate vs {p}'],
  'research.sens.summary': ['Сводка (по успешным точкам)', 'Summary (successful points)'],
  'research.sens.min': ['Минимум', 'Minimum'],
  'research.sens.max': ['Максимум', 'Maximum'],
  'research.sens.range': ['Размах', 'Range'],
  'research.sens.mean': ['Среднее', 'Mean'],
  'research.sens.std': ['Ст. отклонение', 'Std. deviation'],
  'research.sens.failed': ['Ошибок', 'Failed'],
  'research.sens.noSummary': ['Нет успешных измерений', 'No successful measurements'],
  'research.sens.summaryNote': [
    'Сводку считает сервер по точкам без ошибок.',
    'The summary is computed by the server over error-free points.'
  ],
  'research.sens.emptyTitle': ['Анализ чувствительности не запускался', 'No sensitivity analysis yet'],
  'research.sens.emptyText': [
    'Выберите параметр и диапазон: сервер измерит D для каждого значения и покажет устойчивость оценки.',
    'Choose a parameter and range: the server measures D for each value and shows how stable the estimate is.'
  ],

  'research.cmp.items': ['Структуры для сравнения', 'Structures to compare'],
  'research.cmp.addFrom': ['Добавить', 'Add from'],
  'research.cmp.bookmark': ['Закладка', 'Bookmark'],
  'research.cmp.reference': ['Каталог', 'Catalogue'],
  'research.cmp.max': ['Не более 8 структур', 'At most 8 structures'],
  'research.cmp.noBookmarks': [
    'В проекте нет закладок — их можно создать в студии.',
    'The project has no bookmarks — create them in the Studio.'
  ],
  'research.cmp.emptyList': [
    'Список пуст. Добавьте текущее состояние студии, закладки или эталонные семейства.',
    'The list is empty. Add the current Studio state, bookmarks or reference families.'
  ],
  'research.cmp.label': ['Подпись', 'Label'],
  'research.cmp.targetHint': [
    'Изменение цели применяется ко всем элементам; у каждого элемента её можно переопределить.',
    'Changing the target applies it to all items; each item can override it.'
  ],
  'research.cmp.needItems': ['Добавьте хотя бы одну структуру', 'Add at least one structure'],
  'research.cmp.masks': ['Измеренные маски', 'Measured masks'],
  'research.cmp.note': [
    'Все структуры измерены на растре одного размера с автоматическим диапазоном масштабов; сравнивайте оценки с учётом доверительных интервалов.',
    'All structures are measured on the same raster size with the automatic scale range; compare estimates taking the confidence intervals into account.'
  ],
  'research.cmp.emptyTitle': ['Сравнение не запускалось', 'No comparison yet'],
  'research.cmp.emptyText': [
    'Соберите до 8 структур справа — оценки, графики и маски появятся здесь.',
    'Collect up to 8 structures on the right — estimates, plots and masks will appear here.'
  ],

  'research.val.config': ['Эталонная проверка', 'Reference check'],
  'research.val.help': [
    'Квадрат, отрезок, окружность, треугольник и ковёр Серпинского, пыль Кантора, кривая Коха — структуры с известной размерностью.',
    'Square, segment, circle, Sierpinski triangle and carpet, Cantor dust, Koch curve — structures with known dimension.'
  ],
  'research.val.run': ['Проверить метод', 'Validate method'],
  'research.val.running': [
    'Сервер строит эталонные маски и измеряет их…',
    'The server builds the reference masks and measures them…'
  ],
  'research.val.explain': [
    'Валидация показывает систематическую погрешность оценщика: на конечном растре box-counting смещает результат (дискретизация, конечное число масштабов, край кадра). С ростом разрешения смещение уменьшается — сравните 512, 1024 и 2048.',
    'Validation shows the estimator’s systematic error: on a finite raster box-counting biases the result (discretisation, finite number of scales, frame edge). The bias shrinks as resolution grows — compare 512, 1024 and 2048.'
  ],
  'research.val.table': ['Теория и оценка · растр {n}×{n}', 'Theory vs estimate · {n}×{n} raster'],
  'research.val.structure': ['Структура', 'Structure'],
  'research.val.formula': ['Формула', 'Formula'],
  'research.val.theory': ['Теория', 'Theory'],
  'research.val.error': ['Погрешность', 'Error'],
  'research.val.ciCovers': ['ДИ содержит теорию', 'CI covers theory'],
  'research.val.fitRange': ['Диапазон s', 's range'],
  'research.val.ciNote': [
    'ДИ часто не содержит теоретическое значение: он описывает только разброс точек вокруг прямой, а не смещение метода.',
    'The CI often does not contain the theoretical value: it describes only scatter around the line, not the method bias.'
  ],
  'research.val.emptyTitle': ['Проверка не выполнялась', 'Not validated yet'],
  'research.val.emptyText': [
    'Запустите проверку, чтобы увидеть, насколько оценщик отклоняется от известных значений.',
    'Run the check to see how far the estimator deviates from known values.'
  ],

  'research.exp.saved': ['Сохранённые эксперименты', 'Saved experiments'],
  'research.exp.none': ['Экспериментов пока нет', 'No experiments yet'],
  'research.exp.noneHint': [
    'Сохраните результат на вкладках измерения или исследований — он попадёт в файл проекта.',
    'Save a result on the measurement or study tabs — it is stored in the project file.'
  ],
  'research.exp.kind': ['Тип', 'Kind'],
  'research.exp.kind.measure': ['измерение', 'measure'],
  'research.exp.kind.image': ['изображение', 'image'],
  'research.exp.kind.resolution': ['разрешение', 'resolution'],
  'research.exp.kind.sensitivity': ['чувствительность', 'sensitivity'],
  'research.exp.kind.compare': ['сравнение', 'compare'],
  'research.exp.kind.other': ['другое', 'other'],
  'research.exp.deleteTitle': ['Удалить эксперимент?', 'Delete experiment?'],
  'research.exp.rerun': ['Повторить и проверить воспроизводимость', 'Re-run & verify reproducibility'],
  'research.exp.rerunHint': [
    'Повторить вычисление с той же конфигурацией и сравнить результат побитно',
    'Re-run with the same configuration and compare the results bit-for-bit'
  ],
  'research.exp.imageNoRerun': [
    'Исходный файл изображения не хранится в проекте — повторите измерение на вкладке «Изображение» (SHA-256 файла есть в конфигурации)',
    'The source image is not stored in the project — re-measure it on the Image tab (the file SHA-256 is in the configuration)'
  ],
  'research.exp.cannotRerun': [
    'Конфигурация эксперимента неполна (старый формат) — повтор невозможен',
    'The experiment configuration is incomplete (legacy format) — cannot re-run'
  ],
  'research.exp.reproduced': ['Результат воспроизведён', 'Reproduced'],
  'research.exp.notReproduced': ['Результат отличается', 'Result differs'],
  'research.exp.reproExplain': [
    'Сравниваются оценка D, числа ячеек N(s), флаги регрессии и хэш конфигурации.',
    'Compared: D estimate, box counts N(s), fit flags and the configuration hash.'
  ],
  'research.exp.sameD': ['D совпадает', 'Same D'],
  'research.exp.sameRows': ['Таблица масштабов совпадает', 'Same scale table'],
  'research.exp.storedD': ['D (сохранено)', 'D (stored)'],
  'research.exp.newD': ['D (повтор)', 'D (re-run)'],
  'research.exp.deltaD': ['Макс. |ΔD|', 'Max |ΔD|'],
  'research.exp.sameHash': ['Хэш конфигурации совпадает', 'Same config hash'],
  'research.exp.diffHint': [
    'Возможные причины: другая версия вычислительного ядра, изменённые лимиты сервера или эксперимент из старой версии.',
    'Possible causes: a different engine version, changed server limits or an experiment from an older version.'
  ],
  'research.exp.noStoredResult': [
    'В эксперименте нет сохранённого результата для сравнения',
    'The experiment has no stored result to compare with'
  ],
  'research.exp.noRows': ['Нет табличных данных для экспорта', 'No tabular data to export'],
  'research.exp.legacy': [
    'Результат сохранён в старом формате и не может быть отображён; доступен экспорт JSON.',
    'The result was saved in a legacy format and cannot be displayed; JSON export is available.'
  ],
  'research.exp.config': ['Конфигурация (JSON)', 'Configuration (JSON)'],

  // ---- batch image analysis
  'research.tab.batch': ['Пакетный анализ', 'Batch analysis'],
  'research.tab.studies': ['Сохранённые исследования', 'Saved studies'],
  'research.batch.files': ['Изображения пакета', 'Batch images'],
  'research.batch.choose': ['Выбрать изображения', 'Choose images'],
  'research.batch.drop': [
    'Перетащите несколько PNG / JPEG / BMP / TIFF или нажмите для выбора',
    'Drop several PNG / JPEG / BMP / TIFF files or click to choose'
  ],
  'research.batch.formats': [
    'До 24 файлов, каждый ≤ 16 МБ и ≤ 16 Мп. Файлы проверяются на сервере (формат, размер, защита от «бомб декомпрессии»).',
    'Up to 24 files, each ≤ 16 MB and ≤ 16 MP. Files are validated on the server (format, size, decompression-bomb protection).'
  ],
  'research.batch.clear': ['Очистить список', 'Clear list'],
  'research.batch.reject.type': ['неподдерживаемый тип файла', 'unsupported file type'],
  'research.batch.reject.size': ['файл больше 16 МБ', 'file larger than 16 MB'],
  'research.batch.reject.empty': ['пустой файл', 'empty file'],
  'research.batch.reject.count': ['превышен лимит в {max} файлов', 'limit of {max} files exceeded'],
  'research.batch.reject.duplicate': ['файл уже добавлен', 'file already added'],
  'research.batch.binHelp': [
    'Одинаковые параметры применяются ко всем изображениям. По умолчанию структура — тёмные пиксели на светлом фоне (серый < порога).',
    'The same parameters are applied to every image. By default the structure is dark pixels on a light background (gray < threshold).'
  ],
  'research.batch.fitHelp': [
    '«Авто» — рекомендуемый диапазон 2 … min(W, H)/8 px. Смещения сетки: минимум N(s) по нескольким положениям сетки.',
    '“Auto” is the recommended range 2 … min(W, H)/8 px. Grid offsets: minimum N(s) over several grid positions.'
  ],
  'research.batch.offsets': ['Смещения сетки', 'Grid offsets'],
  'research.batch.err.threshold': [
    'Фиксированный порог должен быть в интервале (0, 1)',
    'A fixed threshold must be within (0, 1)'
  ],
  'research.batch.needFiles': ['Добавьте хотя бы одно изображение', 'Add at least one image'],
  'research.batch.run': ['Запустить пакет ({n})', 'Run batch ({n})'],
  'research.batch.disclaimer': [
    'Результат пакета — набор численных оценок размерности бинарных масок. Он зависит от порога, разрешения, сжатия и шума (см. docs/SCIENTIFIC_VALIDATION_RESEARCH.md) и не является доказательством фрактальности.',
    'A batch result is a set of numerical estimates of the dimension of binary masks. It depends on the threshold, resolution, compression and noise (see docs/SCIENTIFIC_VALIDATION_RESEARCH.md) and is not a proof of fractality.'
  ],
  'research.batch.emptyTitle': ['Пакетный анализ изображений', 'Batch image analysis'],
  'research.batch.emptyText': [
    'Добавьте несколько изображений, задайте общие параметры и запустите фоновую задачу. Для каждого файла будут D, 95 % ДИ, R², точки log-log и предупреждения, а также сводная статистика.',
    'Add several images, set the shared parameters and start a background job. Each file gets D, 95 % CI, R², log-log points and warnings, plus aggregate statistics.'
  ],
  'research.batch.defaultName': ['Пакет', 'Batch'],
  'research.batch.result': ['Результат пакета', 'Batch result'],
  'research.batch.methodAudit': [
    'Рекомендации по порогу, разрешению, JPEG и шуму основаны на численном аудите метода на эталонах (python -m backend.research.studies).',
    'Recommendations on threshold, resolution, JPEG and noise are based on a numerical audit of the method on references (python -m backend.research.studies).'
  ],
  'research.batch.otsu': ['Otsu', 'Otsu'],
  'research.batch.fixed': ['порог', 'threshold'],
  'research.batch.noSuccess': ['Ни одно изображение не обработано успешно', 'No image was processed successfully'],
  'research.batch.images': ['Изображений', 'Images'],
  'research.batch.failed': ['ошибок', 'failed'],
  'research.batch.meanD': ['Среднее D̂', 'Mean D̂'],
  'research.batch.meanHint': [
    'Среднее оценок по изображениям; не «истинная» размерность',
    'Mean of per-image estimates; not a “true” dimension'
  ],
  'research.batch.meanCi': ['95 % ДИ среднего', '95 % CI of mean'],
  'research.batch.meanCiHint': [
    't-интервал по разбросу оценок между изображениями (n − 1 степеней свободы)',
    't-interval from the spread between images (n − 1 degrees of freedom)'
  ],
  'research.batch.std': ['Ст. откл.', 'Std. dev.'],
  'research.batch.median': ['Медиана', 'Median'],
  'research.batch.min': ['Мин.', 'Min'],
  'research.batch.max': ['Макс.', 'Max'],
  'research.batch.aggNote': [
    'Сводная статистика описывает разброс оценок между изображениями; ДИ каждого изображения — только неопределённость наклона регрессии, а не систематическое смещение метода.',
    'Aggregate statistics describe the spread between images; the per-image CI only reflects the regression slope uncertainty, not the systematic bias of the method.'
  ],
  'research.batch.inImages': ['{n} из {total}', '{n} of {total}'],
  'research.batch.perImage': ['Результаты по изображениям', 'Per-image results'],
  'research.batch.file': ['Файл', 'File'],
  'research.batch.size': ['Размер', 'Size'],
  'research.batch.thr': ['Порог', 'Threshold'],
  'research.batch.noWarnings': ['нет', 'none'],
  'research.warn.belowRes': [
    'Разрешение ниже {px} px: по исследованию валидации оценка заметно занижена для множеств меры нуль',
    'Resolution below {px} px: according to the validation study the estimate is noticeably biased low for measure-zero sets'
  ],
  'research.warn.isolated': [
    'Изолированные пиксели: {pct} % маски — это может быть шум (он смещает D) или собственная структура типа «пыли»; проверьте маску',
    'Isolated pixels: {pct} % of the mask — this may be noise (it biases D) or a genuine dust-like structure; inspect the mask'
  ],
  'research.warn.jpeg': [
    'JPEG — сжатие с потерями: артефакты у краёв меняют маску и смещают оценку',
    'JPEG is lossy: artefacts near edges change the mask and bias the estimate'
  ],

  // ---- saved studies
  'research.studies.name': ['Название исследования', 'Study name'],
  'research.studies.save': ['Сохранить исследование', 'Save study'],
  'research.studies.savedShort': ['Сохранено', 'Saved'],
  'research.studies.saved': [
    'Исследование сохранено (изображения, маски и параметры)',
    'Study saved (images, masks and parameters)'
  ],
  'research.studies.saveHint': [
    'Сохраняются исходные изображения, бинарные маски и все параметры обработки — повторное открытие воспроизводит числа точно.',
    'Source images, binary masks and all processing parameters are stored — reopening reproduces the numbers exactly.'
  ],
  'research.studies.list': ['Сохранённые исследования', 'Saved studies'],
  'research.studies.refresh': ['Обновить список', 'Refresh list'],
  'research.studies.select': ['Выбрать для сравнения', 'Select for comparison'],
  'research.studies.imgShort': ['изобр.', 'img'],
  'research.studies.loading': ['Загрузка…', 'Loading…'],
  'research.studies.none': [
    'Сохранённых исследований пока нет. Запустите пакетный анализ и сохраните результат.',
    'No saved studies yet. Run a batch analysis and save the result.'
  ],
  'research.studies.compare': ['Сравнение исследований', 'Compare studies'],
  'research.studies.compareHint': ['Отметьте от 2 до 8 исследований.', 'Tick 2 to 8 studies.'],
  'research.studies.compareN': ['Сравнить ({n})', 'Compare ({n})'],
  'research.studies.deleteTitle': [
    'Удалить исследование вместе с изображениями и масками?',
    'Delete the study with its images and masks?'
  ],
  'research.studies.verify': ['Пересчитать и проверить', 'Recompute and verify'],
  'research.studies.jsonImages': ['JSON + изображения', 'JSON + images'],
  'research.studies.params': ['Параметры', 'Parameters'],
  'research.studies.reproOk': [
    'Пересчёт из сохранённых изображений и масок дал бит-в-бит те же D и N(s)',
    'Recomputation from the stored images and masks gave bit-identical D and N(s)'
  ],
  'research.studies.reproFail': [
    'Пересчёт дал другие числа — проверьте версию ядра и целостность файлов',
    'Recomputation gave different numbers — check the engine version and file integrity'
  ],
  'research.studies.fromSource': ['D (из изображения)', 'D (from image)'],
  'research.studies.fromMask': ['D (из маски)', 'D (from mask)'],
  'research.studies.maskSame': ['Маска и N(s) совпадают', 'Mask and N(s) identical'],
  'research.studies.emptyTitle': ['Исследование не выбрано', 'No study selected'],
  'research.studies.emptyText': [
    'Откройте сохранённое исследование из списка справа или отметьте несколько для сравнения.',
    'Open a saved study from the list on the right or tick several to compare them.'
  ],
  'research.studies.methodRepro': [
    'Исследование хранит исходные файлы байт-в-байт, маски без потерь (PNG 1 бит) и параметры; имена файлов генерирует сервер.',
    'A study stores the source files byte-for-byte, lossless masks (1-bit PNG) and the parameters; file names are generated by the server.'
  ],
  'research.studies.diffParams': [
    'Параметры обработки исследований различаются — различия D могут быть вызваны методикой, а не объектами.',
    'The studies were processed with different parameters — differences in D may come from the method, not the objects.'
  ],
  'research.studies.cmpTable': ['Сравнение исследований', 'Study comparison'],
  'research.studies.pooledD': ['D̂ средней кривой', 'D̂ of mean curve'],
  'research.studies.pooledHint': [
    'Средняя кривая: среднее log N(s) по изображениям на общих масштабах; её наклон — дополнительная сводка, а не замена оценок по изображениям.',
    'Mean curve: mean log N(s) over images at common scales; its slope is an additional summary, not a replacement for per-image estimates.'
  ],
  'research.studies.imagesHint': [
    'Каждое изображение отдельной кривой; цвет — исследование.',
    'Every image as its own curve; colour = study.'
  ],
  'research.studies.meanCiWidth': ['Ср. ширина ДИ', 'Mean CI width'],
  'research.studies.delta': ['Δ к первому', 'Δ vs first'],
  'research.studies.welchHint': [
    'Двусторонний t-тест Уэлча для средних D по изображениям (против первого исследования). Малое p не доказывает различия истинных размерностей.',
    'Two-sided Welch t-test of mean per-image D (vs the first study). A small p does not prove that true dimensions differ.'
  ],
  'research.studies.curveMode': ['Кривые на графике', 'Curves on the plot'],
  'research.studies.modePooled': ['Средняя кривая исследования', 'Study mean curve'],
  'research.studies.modeImages': ['Все изображения', 'All images'],
  'research.studies.cmpNote': [
    'Сравниваются численные оценки при указанных параметрах обработки; выводы о «более фрактальном» объекте требуют одинаковых условий съёмки и бинаризации.',
    'Numerical estimates are compared under the stated processing parameters; conclusions about a “more fractal” object require identical acquisition and binarisation conditions.'
  ]
};

export default research;
