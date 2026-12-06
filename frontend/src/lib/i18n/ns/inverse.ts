import type { Dict } from '../index';

const inverse: Dict = {
  'nav.inverse': ['Обратное проектирование', 'Inverse Fractal Design'],
  'inverse.tab.design': ['Проектирование', 'Design'],
  'inverse.tab.bench': ['Эталонные эксперименты', 'Reference experiments'],
  'inverse.chip.reachable': ['цель достигнута', 'target reached'],
  'inverse.chip.unreachable': ['ближайшие решения', 'closest solutions'],

  // empty state
  'inverse.emptyTitle': ['Выберите исходную структуру', 'Choose a source structure'],
  'inverse.emptyText': [
    'Возьмите текущий фрактал из Studio, загрузите изображение или начните с эталонного множества Жюлиа. Затем отредактируйте целевую маску — поиск подберёт параметры формулы, множество которой её воспроизводит.',
    'Take the current Studio fractal, upload an image or start from a reference Julia set. Then edit the target mask — the search finds formula parameters whose set reproduces it.'
  ],
  'inverse.noRunYet': [
    'Поиск ещё не запускался. Отредактируйте цель и нажмите «Найти параметры».',
    'No search yet. Edit the target and press “Find parameters”.'
  ],

  // source
  'inverse.cfg.source': ['Источник', 'Source'],
  'inverse.src.studio': ['Из Studio', 'From Studio'],
  'inverse.src.studioHint': [
    'Маска текущего фрактала Studio (те же параметры и вид, квадратный кадр)',
    'Mask of the current Studio fractal (same parameters and view, square frame)'
  ],
  'inverse.src.upload': ['Загрузить изображение', 'Upload image'],
  'inverse.src.image': ['Изображение', 'Image'],
  'inverse.src.presets': ['Эталонные множества Жюлиа', 'Reference Julia sets'],
  'inverse.src.current': ['Текущий источник', 'Current source'],
  'inverse.src.none': ['Источник не выбран.', 'No source selected.'],
  'inverse.preset.rabbit': ['Кролик Дуади', 'Douady rabbit'],
  'inverse.preset.spiral': ['Спираль', 'Spiral'],
  'inverse.preset.dendrite': ['Дендрит', 'Dendrite'],
  'inverse.preset.seahorse': ['Морской конёк', 'Seahorse'],
  'inverse.img.mode': ['Бинаризация', 'Binarisation'],
  'inverse.img.otsu': ['Оцу (автоматически)', 'Otsu (automatic)'],
  'inverse.img.threshold': ['Порог вручную', 'Manual threshold'],
  'inverse.img.thresholdValue': ['Порог яркости', 'Brightness threshold'],
  'inverse.img.invert': ['Инверсия', 'Invert'],
  'inverse.img.hint': [
    'Без инверсии тёмные пиксели считаются «внутри» (чёрный фрактал на светлом фоне); изображение вписывается в квадрат с полями.',
    'Without inversion dark pixels are “inside” (a black fractal on a light background); the image is letter-boxed into the square.'
  ],
  'inverse.img.reapply': ['Применить к изображению', 'Re-apply to image'],

  // view
  'inverse.cfg.view': ['Область плоскости', 'Plane region'],
  'inverse.editRes': ['Разрешение маски', 'Mask resolution'],
  'inverse.applyView': ['Применить вид', 'Apply view'],
  'inverse.applyViewRebuild': ['Применить вид и перестроить маску', 'Apply view and rebuild mask'],
  'inverse.viewApplied': [
    'Вид применён: маска изображения сопоставлена с новой областью',
    'View applied: the image mask now maps to the new region'
  ],
  'inverse.viewHint': [
    'Маска покрывает ровно этот квадрат комплексной плоскости (span — ширина, мнимая ось вверх). Для источника-формулы смена вида перестраивает маску (правки можно вернуть через отмену).',
    'The mask covers exactly this square of the complex plane (span = width, imaginary axis up). For formula sources a view change rebuilds the mask (edits can be restored with undo).'
  ],

  // editor
  'inverse.editor': ['Редактор цели', 'Target editor'],
  'inverse.tools': ['Инструменты', 'Tools'],
  'inverse.tool.brush': ['Кисть: добавить к цели', 'Brush: add to target'],
  'inverse.tool.eraser': ['Ластик: убрать из цели', 'Eraser: remove from target'],
  'inverse.tool.fill': [
    'Заливка области (клик по дыре — заполнить, по пятну — удалить)',
    'Flood fill (click a hole to fill, a blob to remove)'
  ],
  'inverse.tool.roi': ['Кисть области интереса (ROI)', 'Region-of-interest brush (ROI)'],
  'inverse.tool.roiRect': ['Прямоугольник ROI', 'ROI rectangle'],
  'inverse.tool.protect': ['Защищённая область', 'Protected area'],
  'inverse.undo': ['Отменить', 'Undo'],
  'inverse.redo': ['Повторить', 'Redo'],
  'inverse.historyHint': ['Шагов в истории (до 60)', 'History steps (up to 60)'],
  'inverse.brushSize': ['Кисть', 'Brush'],
  'inverse.showRender': ['Цветной рендер под маской', 'Colour render below'],
  'inverse.showSource': ['Исходная маска (подложка)', 'Original mask (underlay)'],
  'inverse.opacity': ['Непрозрачность цели', 'Target opacity'],
  'inverse.layers': ['Слои', 'Layers'],
  'inverse.layer.target': ['Цель (белое = внутри)', 'Target (white = inside)'],
  'inverse.layer.roi': ['Область интереса', 'Region of interest'],
  'inverse.layer.protected': ['Защищённая область', 'Protected area'],
  'inverse.clearLayer': ['Очистить слой', 'Clear layer'],
  'inverse.invertTarget': ['Инвертировать цель', 'Invert target'],
  'inverse.resetTarget': ['Вернуть исходную', 'Restore original'],
  'inverse.resetTargetHint': ['Заменить цель исходной маской источника', 'Replace the target with the source mask'],
  'inverse.canvasAria': ['Холст редактирования маски', 'Mask editing canvas'],
  'inverse.editorHint': [
    'B — кисть, E — ластик, F — заливка, R — ROI (повторно — прямоугольник), P — защита, [ ] — размер кисти, Ctrl+Z / Ctrl+Shift+Z — отмена/повтор. Правая кнопка или Alt — стирание на текущем слое.',
    'B brush, E eraser, F fill, R ROI (again: rectangle), P protected, [ ] brush size, Ctrl+Z / Ctrl+Shift+Z undo/redo. Right button or Alt erases on the current layer.'
  ],
  'inverse.legendEditor': [
    'Белое — цель, фиолетовое — исходная маска, голубое — ROI, янтарное — защищённые пиксели.',
    'White — target, violet — original mask, cyan — ROI, amber — protected pixels.'
  ],

  // search settings
  'inverse.cfg.search': ['Пространство поиска', 'Search space'],
  'inverse.families': ['Семейства формул', 'Formula families'],
  'inverse.catalogError': ['Каталог обратного поиска недоступен', 'Inverse search catalogue unavailable'],
  'inverse.method': ['Метод', 'Method'],
  'inverse.method.multilevel': ['Многоуровневый (Соболь + Нелдер–Мид)', 'Multilevel (Sobol + Nelder–Mead)'],
  'inverse.method.differential_evolution': ['Дифференциальная эволюция', 'Differential evolution'],
  'inverse.method.random': ['Случайный поиск', 'Random search'],
  'inverse.method.multilevel.help': [
    'Квазислучайная выборка на грубом разрешении, отбор различных перспективных областей и их уточнение симплекс-методом.',
    'Quasi-random sampling at a coarse resolution, selection of distinct promising basins, simplex refinement of each.'
  ],
  'inverse.method.differential_evolution.help': [
    'Популяционный глобальный оптимизатор SciPy (rand/1/bin) на разрешении поиска.',
    'SciPy population-based global optimiser (rand/1/bin) at the search resolution.'
  ],
  'inverse.method.random.help': [
    'Равномерная выборка параметров — честная базовая линия для сравнения.',
    'Uniform parameter sampling — the honest baseline for comparison.'
  ],
  'inverse.budget': ['Бюджет (вычислений)', 'Budget (evaluations)'],
  'inverse.newSeed': ['Новое зерно генератора', 'New generator seed'],
  'inverse.searchRes': ['Разрешение поиска', 'Search resolution'],
  'inverse.align': ['Выравнивание', 'Alignment'],
  'inverse.align.none': ['Нет (вид фиксирован)', 'None (fixed view)'],
  'inverse.align.similarity': ['Подобие (сдвиг + масштаб)', 'Similarity (shift + scale)'],
  'inverse.align.none.help': [
    'Кандидат рендерится ровно в выбранной области плоскости.',
    'Candidates are rendered in exactly the chosen plane region.'
  ],
  'inverse.align.similarity.help': [
    'Вид кандидата подгоняется сдвигом и масштабом — полезно для загруженных изображений с неизвестной областью.',
    'The candidate view is fitted by shift and scale — useful for uploaded images with an unknown region.'
  ],
  'inverse.local': ['Локальный поиск от текущих параметров', 'Local search from current parameters'],
  'inverse.localRadius': ['Радиус окрестности', 'Neighbourhood radius'],
  'inverse.localStart': ['Старт', 'Start'],
  'inverse.localNoStart': [
    'Нет стартовых параметров: источник — изображение или семейства не выбраны.',
    'No start parameters: the source is an image or no families are selected.'
  ],
  'inverse.cfg.weights': ['Веса функции потерь', 'Loss weights'],
  'inverse.w.roi': ['Область интереса', 'Region of interest'],
  'inverse.w.protected': ['Защищённые области', 'Protected areas'],
  'inverse.w.global': ['Вся маска', 'Whole mask'],
  'inverse.w.complexity': ['Штраф за сложность', 'Complexity penalty'],
  'inverse.w.roi.help': [
    'Вес ошибки внутри ROI — там, где цель изменена',
    'Weight of the error inside the ROI — where the target was changed'
  ],
  'inverse.w.protected.help': [
    'Вес ошибки в защищённых пикселях — они должны остаться как в цели',
    'Weight of the error on protected pixels — they must stay as in the target'
  ],
  'inverse.w.global.help': ['Вес ошибки по всей маске', 'Weight of the error over the whole mask'],
  'inverse.w.complexity.help': [
    'Штраф Оккама: число свободных параметров семейства × вес',
    'Occam penalty: number of free parameters of the family × weight'
  ],
  'inverse.cfg.run': ['Запуск', 'Run'],
  'inverse.run': ['Найти параметры', 'Find parameters'],
  'inverse.elapsed': ['Время', 'Elapsed'],
  'inverse.evals': ['Вычислений', 'Evaluations'],
  'inverse.err.noSource': ['Сначала выберите источник и получите маску.', 'Choose a source and obtain a mask first.'],
  'inverse.err.noFamily': ['Выберите хотя бы одно семейство.', 'Select at least one family.'],
  'inverse.err.emptyTarget': ['Цель пуста: нарисуйте структуру.', 'The target is empty: draw a structure.'],
  'inverse.err.fullTarget': [
    'Цель заполнена целиком: форма не задана.',
    'The target is completely filled: no shape is defined.'
  ],
  'inverse.err.budget': ['Бюджет должен быть не меньше 10.', 'The budget must be at least 10.'],

  // results
  'inverse.candidates': ['Кандидаты', 'Candidates'],
  'inverse.sortBy': ['Сортировка', 'Sort'],
  'inverse.sort.loss': ['потери', 'loss'],
  'inverse.sort.iou': ['IoU', 'IoU'],
  'inverse.sort.dice': ['Dice', 'Dice'],
  'inverse.sort.ssim': ['SSIM', 'SSIM'],
  'inverse.sort.boundary': ['граница', 'boundary'],
  'inverse.sort.complexity': ['сложность', 'complexity'],
  'inverse.selected': ['Кандидат', 'Candidate'],
  'inverse.ambiguous': ['неоднозначен с', 'ambiguous with'],
  'inverse.ambiguousHint': [
    'Эти кандидаты дают почти ту же маску — по цели их не различить',
    'These candidates produce almost the same mask — the target cannot tell them apart'
  ],
  'inverse.openStudio': ['Открыть в Studio', 'Open in Studio'],
  'inverse.openedInStudio': ['Параметры кандидата загружены в Studio', 'Candidate parameters loaded into Studio'],
  'inverse.exportDiff': ['PNG разницы', 'Diff PNG'],
  'inverse.targetMask': ['Цель', 'Target'],
  'inverse.candidateMask': ['Кандидат', 'Candidate'],
  'inverse.diffMap': ['Карта различий', 'Difference map'],
  'inverse.colorRender': ['Рендер кандидата', 'Candidate render'],
  'inverse.cmp.side': ['Рядом', 'Side by side'],
  'inverse.cmp.slider': ['Шторка', 'Slider'],
  'inverse.cmp.blink': ['Мерцание', 'Blink'],
  'inverse.cmp.diff': ['Разница', 'Difference'],
  'inverse.cmp.split': ['Положение шторки', 'Slider position'],
  'inverse.diff.match': ['совпадение', 'match'],
  'inverse.diff.missing': ['не хватает (есть в цели)', 'missing (in target only)'],
  'inverse.diff.extra': ['лишнее (только у кандидата)', 'extra (candidate only)'],
  'inverse.diff.neither': ['снаружи у обоих', 'outside in both'],
  'inverse.diff.protected': ['контур защищённой области', 'protected-area outline'],
  'inverse.m.loss': ['Потери', 'Loss'],
  'inverse.m.loss.help': [
    'Взвешенная ошибка (вся маска, ROI, защита) + штраф сложности; меньше — лучше',
    'Weighted error (whole mask, ROI, protected) + complexity penalty; lower is better'
  ],
  'inverse.m.iou.help': ['Пересечение / объединение множеств «внутри»', 'Intersection over union of the inside sets'],
  'inverse.m.dice.help': ['Коэффициент Дайса 2|A∩B| / (|A|+|B|)', 'Dice coefficient 2|A∩B| / (|A|+|B|)'],
  'inverse.m.pixel_accuracy': ['Точность пикселей', 'Pixel accuracy'],
  'inverse.m.pixel_accuracy.help': [
    'Доля совпавших пикселей (зависит от доли фона)',
    'Fraction of matching pixels (depends on the background share)'
  ],
  'inverse.m.boundary': ['Граница, ср.', 'Boundary, mean'],
  'inverse.m.boundary.help': [
    'Среднее симметричное расстояние между границами, пиксели',
    'Mean symmetric distance between the boundaries, pixels'
  ],
  'inverse.m.hd95.help': [
    '95-й перцентиль расстояния Хаусдорфа между границами, пиксели',
    '95th percentile Hausdorff distance between the boundaries, pixels'
  ],
  'inverse.m.ssim.help': ['Структурное сходство масок (SSIM)', 'Structural similarity of the masks (SSIM)'],
  'inverse.m.complexity': ['Сложность', 'Complexity'],
  'inverse.m.complexity.help': [
    'Число свободных параметров + структурные выборы семейства',
    'Free parameters + structural choices of the family'
  ],
  'inverse.m.roi_error': ['Ошибка в ROI', 'ROI error'],
  'inverse.m.outside_error': ['Ошибка вне ROI', 'Outside-ROI error'],
  'inverse.m.protected_error': ['Ошибка защиты', 'Protected error'],
  'inverse.m.roi_error.help': [
    'Доля неверных пикселей внутри области интереса',
    'Fraction of wrong pixels inside the region of interest'
  ],
  'inverse.m.outside_error.help': [
    'Доля неверных пикселей вне области интереса',
    'Fraction of wrong pixels outside the region of interest'
  ],
  'inverse.m.protected_error.help': [
    'Доля изменившихся защищённых пикселей',
    'Fraction of protected pixels that changed'
  ],
  'inverse.unreachable': [
    'Цель недостижима в выбранных семействах.',
    'The target is not reachable in the selected families.'
  ],
  'inverse.unreachableText': [
    'Показаны ближайшие решения (лучший IoU {iou}). Попробуйте другие семейства, больший бюджет или менее радикальную правку.',
    'The closest solutions are shown (best IoU {iou}). Try other families, a larger budget or a less radical edit.'
  ],
  'inverse.reachable': [
    'Найдены параметры, воспроизводящие цель (лучший IoU {iou}). Результат — формула и параметры, а не отредактированное изображение.',
    'Parameters reproducing the target were found (best IoU {iou}). The result is a formula with parameters, not an edited image.'
  ],
  'inverse.ambiguityTitle': ['Неоднозначность.', 'Ambiguity.'],
  'inverse.ambiguityText': [
    'Несколько наборов параметров дают практически одинаковую маску; по одной цели выбрать «истинный» нельзя. Для множеств Жюлиа c и c̄ дают зеркальные множества.',
    'Several parameter sets produce practically the same mask; a single target cannot pick the “true” one. For Julia sets c and c̄ give mirror-image sets.'
  ],
  'inverse.serverSays': ['Сервер', 'Server'],
  'inverse.notes': ['Замечания поиска', 'Search notes'],
  'inverse.disclaimer': [
    'Проценты сходства (IoU, Dice, точность) — геометрическое совпадение масок в выбранной области, а не вероятность того, что формула «истинная». Кандидаты — найденные решения оптимизации, не доказательства.',
    'Similarity percentages (IoU, Dice, accuracy) measure the geometric overlap of the masks in the chosen region, not the probability that a formula is “true”. Candidates are optimisation results, not proofs.'
  ],
  'inverse.noCandidates': ['Поиск не вернул кандидатов.', 'The search returned no candidates.'],
  'inverse.convergence': ['Сходимость: лучшие потери', 'Convergence: best loss'],
  'inverse.noTrace': ['Нет данных сходимости', 'No convergence data'],
  'inverse.axis.evals': ['вычислений', 'evaluations'],
  'inverse.axis.loss': ['лучшие потери', 'best loss'],
  'inverse.baselineLine': ['лучший случайный поиск', 'best random search'],
  'inverse.baseline': ['Сравнение с базовой линией', 'Baseline comparison'],
  'inverse.baselineBest': ['Лучший случайный', 'Best random'],
  'inverse.beatsBaseline': [
    'Метод лучше случайного поиска: потери ниже на {p}.',
    'The method beats random search: loss lower by {p}.'
  ],
  'inverse.notBeatsBaseline': [
    'Метод не превзошёл случайный поиск с тем же бюджетом.',
    'The method did not beat random search with the same budget.'
  ],
  'inverse.baselineIsMethod': [
    'Выбран сам случайный поиск — он и есть базовая линия.',
    'Random search itself was selected — it is the baseline.'
  ],
  'inverse.noBaseline': ['Базовая линия не рассчитана.', 'No baseline was computed.'],

  // experiments
  'inverse.exp.title': ['Эксперименты', 'Experiments'],
  'inverse.exp.name': ['Название эксперимента', 'Experiment name'],
  'inverse.exp.save': ['Сохранить эксперимент', 'Save experiment'],
  'inverse.exp.saved': ['Эксперимент сохранён на сервере', 'Experiment saved on the server'],
  'inverse.exp.opened': [
    'Эксперимент открыт: цель, слои, вид, настройки и результат восстановлены',
    'Experiment opened: target, layers, view, settings and result restored'
  ],
  'inverse.exp.empty': ['Сохранённых экспериментов нет.', 'No saved experiments.'],
  'inverse.exp.open': ['Открыть эксперимент', 'Open experiment'],
  'inverse.exp.csv': ['CSV кандидатов', 'Candidates CSV'],
  'inverse.exp.refresh': ['Обновить список', 'Refresh list'],
  'inverse.exp.deleteTitle': ['Удалить эксперимент?', 'Delete experiment?'],

  // benchmarks
  'inverse.bench.intro': [
    'Эталонные эксперименты: маска строится из известных параметров, затем поиск должен их восстановить. Так проверяется, что метод находит правду там, где она известна, и честно сравнивается со случайным поиском.',
    'Reference experiments: a mask is built from known parameters and the search must recover them. This checks that the method finds the truth where it is known and compares it honestly with random search.'
  ],
  'inverse.bench.emptyTitle': ['Эталоны ещё не запускались', 'Reference experiments not run yet'],
  'inverse.bench.emptyText': [
    'Быстрый режим занимает от десятков секунд; полный — несколько минут.',
    'Quick mode takes tens of seconds; the full run takes several minutes.'
  ],
  'inverse.bench.run': ['Запустить эталоны', 'Run reference experiments'],
  'inverse.bench.quick': ['Быстрый режим', 'Quick mode'],
  'inverse.bench.quickHint': [
    'Меньше экспериментов и бюджета — для проверки работоспособности.',
    'Fewer experiments and smaller budget — a smoke test.'
  ],
  'inverse.bench.table': ['Результаты', 'Results'],
  'inverse.bench.passed': ['успешно {ok} из {n}', '{ok} of {n} passed'],
  'inverse.bench.title': ['Эксперимент', 'Experiment'],
  'inverse.bench.truth': ['Истинные', 'Truth'],
  'inverse.bench.recovered': ['Найденные', 'Recovered'],
  'inverse.bench.paramError': ['Ошибка парам.', 'Param. error'],
  'inverse.bench.success': ['Успех', 'Success'],
  'inverse.bench.criterion': ['Критерий', 'Criterion'],
  'inverse.bench.time': ['Время', 'Time'],
  'inverse.bench.summary': ['Сводка', 'Summary'],
  'inverse.bench.criteria': ['Критерии успеха', 'Success criteria'],

  // help
  'inverse.help.title': ['Как это работает', 'How it works'],
  'inverse.help.show': ['Как работает обратное проектирование?', 'How does inverse design work?'],
  'inverse.help.what': [
    'Ищутся числовые параметры (например, c у множества Жюлиа z² + c) выбранных семейств формул, при которых множество «внутри» (точки, не убежавшие за max_iter итераций) совпадает с целевой маской в заданной области плоскости.',
    'The search looks for numeric parameters (e.g. c of the Julia set z² + c) of the selected formula families whose “inside” set (points that do not escape within max_iter iterations) matches the target mask in the given plane region.'
  ],
  'inverse.help.masks': [
    'Цель — бинарная маска, выровненная с видом: пиксель маски соответствует точке плоскости. ROI отмечает изменённую область (ошибка там весит больше), защищённые пиксели должны сохраниться.',
    'The target is a binary mask aligned with the view: each mask pixel is a point of the plane. The ROI marks the edited area (errors there weigh more); protected pixels must be preserved.'
  ],
  'inverse.help.search': [
    'Каждое вычисление — рендер маски кандидата на сервере (Numba). Многоуровневый метод сначала грубо сканирует пространство, затем уточняет лучшие области; параллельно с тем же бюджетом запускается случайный поиск для сравнения.',
    'Every evaluation renders a candidate mask on the server (Numba). The multilevel method first scans the space coarsely, then refines the best basins; random search with the same budget runs alongside as a baseline.'
  ],
  'inverse.help.loss': [
    'Потери = взвешенная доля ошибочных пикселей (вся маска, ROI, защита) + штраф за сложность семейства. Метрики IoU, Dice, расстояние границ и SSIM показываются отдельно.',
    'Loss = weighted fraction of wrong pixels (whole mask, ROI, protected) + a family complexity penalty. IoU, Dice, boundary distance and SSIM are reported separately.'
  ],
  'inverse.help.candidates': [
    'Результат — список кандидатов, а не единственный ответ: произвольно нарисованная форма может вообще не быть множеством Жюлиа, тогда показываются ближайшие решения и это явно сообщается.',
    'The result is a list of candidates, not a single answer: an arbitrary drawn shape may not be a Julia set at all; then the closest solutions are shown and this is stated explicitly.'
  ],
  'inverse.help.mirror': [
    'Зеркальная неоднозначность: множество Жюлиа для c̄ (сопряжённое) — зеркальное отражение множества для c относительно вещественной оси. Почти симметричная цель не позволяет выбрать между c и c̄.',
    'Mirror ambiguity: the Julia set of c̄ (the conjugate) is the mirror image of the set for c across the real axis. A nearly symmetric target cannot choose between c and c̄.'
  ],
  'inverse.help.reproducible': [
    'Любой кандидат воспроизводим: «Открыть в Studio» загружает его параметры и вид, а при том же зерне, бюджете и настройках поиск повторяется.',
    'Every candidate is reproducible: “Open in Studio” loads its parameters and view, and with the same seed, budget and settings the search repeats.'
  ],
  'inverse.help.keys': [
    'Горячие клавиши редактора: B, E, F, R, P, [ ], Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y.',
    'Editor shortcuts: B, E, F, R, P, [ ], Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y.'
  ],

  // formula discovery
  'inverse.tab.formula': ['Поиск формулы', 'Formula Discovery'],
  'inverse.fd.intro': [
    'Какой шаблон из библиотеки формул лучше всего объясняет текущую цель? Каждое семейство ищется с одинаковым бюджетом; рейтинг — потери + штраф за сложность (принцип Оккама). Шаблоны в пределах допуска от лучшего помечены как равноценные. Цель берётся из редактора на вкладке «Проектирование».',
    'Which template of the formula library explains the current target best? Every family is searched with the same budget; the ranking is loss + complexity penalty (Occam’s razor). Templates within the tolerance of the best are marked equivalent. The target comes from the editor on the Design tab.'
  ],
  'inverse.fd.emptyTitle': ['Сравнение шаблонов ещё не запускалось', 'No template comparison yet'],
  'inverse.fd.emptyText': [
    'Подготовьте цель на вкладке «Проектирование» и запустите поиск формулы.',
    'Prepare a target on the Design tab and run formula discovery.'
  ],
  'inverse.fd.run': ['Найти формулу', 'Discover formula'],
  'inverse.fd.ranking': ['Рейтинг шаблонов', 'Template ranking'],
  'inverse.fd.template': ['Шаблон', 'Template'],
  'inverse.fd.formula': ['Лучшая формула', 'Best formula'],
  'inverse.fd.score': ['Оценка со штрафом', 'Penalised score'],
  'inverse.fd.scoreHint': [
    'Потери + вес сложности × сложность; меньше — лучше',
    'Loss + complexity weight × complexity; lower is better'
  ],
  'inverse.fd.equivalent': ['равноценно', 'equivalent'],
  'inverse.fd.equivalentHint': [
    'Оценка в пределах допуска от лучшей: по этой цели шаблоны не различить',
    'Score within the tolerance of the best: the target cannot distinguish these templates'
  ],
  'inverse.fd.alternatives': ['Другие решения внутри семейства', 'Other solutions within the family'],
  'inverse.fd.familiesHint': [
    'По умолчанию — быстрые семейства из каталога (discovery_families).',
    'Defaults to the fast families from the catalogue (discovery_families).'
  ],
  'inverse.fd.budget': ['Бюджет на семейство', 'Budget per family'],
  'inverse.fd.complexityWeight': ['Вес сложности', 'Complexity weight'],
  'inverse.fd.tolerance': ['Допуск равноценности', 'Equivalence tolerance'],
  'inverse.fd.toleranceHint': [
    'Шаблоны, чья оценка хуже лучшей не более чем на допуск, считаются равноценными.',
    'Templates whose score is within the tolerance of the best are considered equivalent.'
  ],
  'inverse.fd.targetHint': [
    'Используются текущая цель, вид и max_iter из вкладки «Проектирование».',
    'Uses the current target, view and max_iter from the Design tab.'
  ],
  'inverse.bench.beats': [
    'метод лучше случайного поиска в {k} из {n} сравнений',
    'method beats random search in {k} of {n} comparisons'
  ]
};

export default inverse;
