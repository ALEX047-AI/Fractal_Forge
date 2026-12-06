import type { Dict } from '../index';

const discovery: Dict = {
  'discovery.cfg.family': ['Семейство и пространство поиска', 'Family and search space'],
  'discovery.cfg.search': ['Поиск', 'Search'],
  'discovery.cfg.weights': ['Веса критериев', 'Criterion weights'],
  'discovery.cfg.run': ['Запуск', 'Run'],

  'discovery.maxIter': ['Итерации (max_iter)', 'Iterations (max_iter)'],
  'discovery.baseHelp': [
    'Базовые параметры и вид — значения по умолчанию для семейства; параметры из пространства поиска их переопределяют.',
    'Base parameters and view are the family defaults; parameters from the search space override them.'
  ],
  'discovery.space': ['Диапазоны параметров', 'Parameter ranges'],
  'discovery.spaceReset': ['Из каталога', 'From catalogue'],
  'discovery.spaceHelp': [
    'Нижняя / верхняя граница, шкала (lin — равномерно, log — равномерно по логарифму) и тип (int — округление).',
    'Lower / upper bound, scale (lin = uniform, log = uniform in log) and type (int = rounded).'
  ],
  'discovery.lo': ['нижняя граница', 'lower bound'],
  'discovery.hi': ['верхняя граница', 'upper bound'],
  'discovery.scale': ['Шкала', 'Scale'],
  'discovery.type': ['Тип', 'Type'],
  'discovery.space.range': [
    'Нижняя граница должна быть меньше верхней',
    'The lower bound must be below the upper bound'
  ],
  'discovery.space.logPositive': [
    'Логарифмическая шкала требует положительных границ',
    'A log scale requires positive bounds'
  ],

  'discovery.strategy': ['Стратегия', 'Strategy'],
  'discovery.strategy.random': ['Случайный поиск', 'Random search'],
  'discovery.strategy.evolution': ['Эволюционная стратегия', 'Evolution strategy'],
  'discovery.strategy.random.help': [
    'Равномерная (или лог-равномерная) выборка внутри диапазонов — честная базовая линия.',
    'Uniform (or log-uniform) sampling inside the ranges — the honest baseline.'
  ],
  'discovery.strategy.evolution.help': [
    '30% бюджета — случайная инициализация, затем гауссовы мутации вокруг лучших кандидатов с уменьшающимся шагом.',
    '30% of the budget is random initialisation, then Gaussian mutations around the elite with a shrinking step.'
  ],
  'discovery.budget': ['Бюджет (оценок)', 'Budget (evaluations)'],
  'discovery.keep': ['Кандидатов в выдаче', 'Candidates kept'],
  'discovery.newSeed': ['Новое зерно генератора', 'New generator seed'],
  'discovery.seedHelp': [
    'Зерно — вход детерминированного генератора сервера: при том же зерне, диапазонах, весах и бюджете запуск повторяется побитно.',
    'The seed feeds the server’s deterministic generator: with the same seed, ranges, weights and budget the run repeats bit-for-bit.'
  ],
  'discovery.size': ['Размер оценочного изображения', 'Evaluation image size'],
  'discovery.weightsZero': [
    'Все веса равны нулю: оценка кандидатов будет нулевой.',
    'All weights are zero: every candidate will score zero.'
  ],

  'discovery.run': ['Запустить поиск', 'Run search'],
  'discovery.compare': ['Сравнить стратегии', 'Compare strategies'],
  'discovery.compareHint': [
    'Последовательно запустить случайный поиск и эволюцию с одинаковыми зерном и бюджетом и наложить кривые',
    'Run random search and evolution sequentially with the same seed and budget and overlay the curves'
  ],
  'discovery.phase': ['Сравнение: этап {n}/2 — {s}', 'Comparison: step {n}/2 — {s}'],
  'discovery.err.emptySpace': ['Включите хотя бы один параметр поиска', 'Enable at least one search parameter'],
  'discovery.err.space': ['Исправьте диапазоны параметров', 'Fix the parameter ranges'],
  'discovery.err.span': ['Ширина вида (span) должна быть положительной', 'The view span must be positive'],

  'discovery.disclaimerTitle': ['Важно:', 'Important:'],
  'discovery.disclaimer': [
    'найденные структуры — кандидаты, отобранные по численным критериям, для дальнейшего исследования; это не доказательство открытия новых математических объектов.',
    'found structures are candidates selected by numerical criteria for further study; they are not proof of new mathematical objects.'
  ],
  'discovery.serverSays': ['текст сервера', 'server text'],

  'discovery.history': ['Лучшая оценка по ходу поиска', 'Best score during the search'],
  'discovery.axis.evaluation': ['Номер оценки', 'Evaluation #'],
  'discovery.axis.best': ['Лучший score', 'Best score'],
  'discovery.cmpTitle': ['Сравнение стратегий (равный бюджет)', 'Strategy comparison (equal budget)'],
  'discovery.runSummary': ['Сводка запуска', 'Run summary'],
  'discovery.best': ['Лучший score', 'Best score'],
  'discovery.toBest': ['До лучшего', 'To best'],
  'discovery.toBestHint': [
    'Номер оценки, на которой достигнут итоговый лучший score',
    'Evaluation at which the final best score was reached'
  ],
  'discovery.evals': ['Оценок', 'Evals'],
  'discovery.cmpNote': [
    'Обе стратегии получили одинаковые зерно, бюджет, диапазоны и веса. Один запуск — не статистика: для вывода повторите сравнение с несколькими зёрнами. Щёлкните строку, чтобы показать кандидатов этой стратегии.',
    'Both strategies used the same seed, budget, ranges and weights. One run is not statistics: repeat with several seeds before concluding. Click a row to show that strategy’s candidates.'
  ],
  'discovery.runNote': [
    'Зерно {seed}, бюджет {budget}. Повтор с теми же настройками даёт тот же результат.',
    'Seed {seed}, budget {budget}. Re-running with the same settings gives the same result.'
  ],
  'discovery.summary': ['{n} оценок · {k} кандидатов · {ms} мс', '{n} evaluations · {k} candidates · {ms} ms'],

  'discovery.candidates': ['Кандидаты', 'Candidates'],
  'discovery.savedList': ['Сохранённые', 'Saved'],
  'discovery.sortBy': ['Сортировка', 'Sort'],
  'discovery.sortDesc': ['По убыванию', 'Descending'],
  'discovery.sortAsc': ['По возрастанию', 'Ascending'],
  'discovery.csvHint': ['Кандидаты: метрики и параметры (CSV)', 'Candidates: metrics and parameters (CSV)'],
  'discovery.jsonHint': [
    'Конфигурация запуска и история для воспроизведения (JSON)',
    'Run configuration and history for reproduction (JSON)'
  ],
  'discovery.needRun': ['Сначала выполните поиск', 'Run a search first'],
  'discovery.emptyTitle': ['Поиск ещё не запускался', 'No search yet'],
  'discovery.emptyText': [
    'Настройте семейство, диапазоны, бюджет и веса справа. Каждый кандидат вычисляется и оценивается на сервере.',
    'Set up the family, ranges, budget and weights on the right. Every candidate is computed and scored on the server.'
  ],
  'discovery.noCandidates': [
    'Нет кандидатов: все оценки завершились ошибкой или вырождены. Измените диапазоны.',
    'No candidates: all evaluations failed or were degenerate. Change the ranges.'
  ],
  'discovery.thumbAlt': ['Кандидат №{rank}', 'Candidate #{rank}'],
  'discovery.score': ['Score', 'Score'],
  'discovery.inside': ['внутри', 'inside'],
  'discovery.evalIndexHint': [
    'Номер оценки в запуске (для воспроизведения)',
    'Evaluation number within the run (for reproduction)'
  ],
  'discovery.open': ['В студию', 'Open in Studio'],
  'discovery.opened': ['Параметры кандидата загружены в студию', 'Candidate parameters loaded into the Studio'],
  'discovery.saveHint': [
    'Сохранить кандидата в проекте вместе с метриками и конфигурацией поиска',
    'Save the candidate to the project with its metrics and search configuration'
  ],
  'discovery.saved': ['Сохранён', 'Saved'],
  'discovery.alreadySaved': [
    'Кандидат с такими параметрами уже сохранён',
    'A candidate with these parameters is already saved'
  ],
  'discovery.savedOk': ['Кандидат сохранён в проекте', 'Candidate saved to the project'],
  'discovery.savedEmpty': ['Сохранённых кандидатов нет', 'No saved candidates'],
  'discovery.savedEmptyHint': [
    'Сохраняйте интересные результаты кнопкой «Сохранить» на карточке кандидата.',
    'Save interesting results with the Save button on a candidate card.'
  ],
  'discovery.deleteTitle': ['Удалить сохранённого кандидата?', 'Delete saved candidate?'],

  'discovery.metricsTitle': ['Что означают метрики', 'What the metrics mean'],
  'discovery.showMetricsHelp': ['Что означают метрики?', 'What do the metrics mean?'],
  'discovery.metricsNote': [
    'Все метрики нормированы в [0, 1] и считаются по полю итераций, а не по цветам, поэтому не зависят от палитры. Score — взвешенное среднее; почти полностью «внутренние» или однородные изображения штрафуются (×0.2).',
    'All metrics are normalised to [0, 1] and computed from the iteration field, not colours, so they do not depend on the palette. Score is the weighted mean; almost fully “inside” or uniform images are penalised (×0.2).'
  ],
  'discovery.metric.score': ['Score', 'Score'],
  'discovery.metric.score.help': [
    'взвешенное среднее пяти критериев с текущими весами',
    'weighted mean of the five criteria with the current weights'
  ],
  'discovery.metric.entropy': ['Энтропия', 'Entropy'],
  'discovery.metric.entropy.help': [
    'нормированная энтропия Шеннона гистограммы значений поля (64 корзины): насколько разнообразны уровни',
    'normalised Shannon entropy of the field-value histogram (64 bins): how varied the levels are'
  ],
  'discovery.metric.edge_density': ['Плотность границ', 'Edge density'],
  'discovery.metric.edge_density.help': [
    'доля пикселей с заметным градиентом поля (×2.5, обрезано до 1): количество деталей',
    'share of pixels with a noticeable field gradient (×2.5, clipped to 1): amount of detail'
  ],
  'discovery.metric.complexity': ['Сложность', 'Complexity'],
  'discovery.metric.complexity.help': [
    'коэффициент сжатия zlib квантованного поля: плохо сжимаемое — сложнее',
    'zlib compression ratio of the quantised field: harder to compress = more complex'
  ],
  'discovery.metric.diversity': ['Разнообразие', 'Diversity'],
  'discovery.metric.diversity.help': [
    'доля блоков 8×8 с заметной вариацией: структура распределена по кадру, а не сосредоточена в углу',
    'share of 8×8 blocks with noticeable variation: structure spread over the frame rather than in one corner'
  ],
  'discovery.metric.dimension': ['Размерность', 'Dimension'],
  'discovery.metric.dimension.help': [
    'оценка box-counting размерности границы множества D̂, отображённая в [0, 1] как D̂ − 1; это оценка, а не точное значение: на малом оценочном растре в регрессию входят 3–4 масштаба, обычно она занижена',
    'box-counting estimate of the set-boundary dimension D̂ mapped to [0, 1] as D̂ − 1; an estimate, not an exact value: on the small evaluation raster only 3–4 scales enter the regression and it is usually biased low'
  ],
  'discovery.metric.dimension_raw': ['D̂ границы', 'Boundary D̂'],
  'discovery.metric.dimension_raw.help': [
    'сырая оценка box-counting размерности границы множества на оценочном растре (масштабы 2 px … ⅛ размера); пусто, если граница меньше 64 пикселей',
    'raw box-counting estimate of the set-boundary dimension on the evaluation raster (scales 2 px … ⅛ of the size); empty if the boundary has fewer than 64 pixels'
  ],
  'discovery.metric.inside_fraction': ['Доля внутри', 'Inside fraction'],
  'discovery.metric.inside_fraction.help': [
    'доля пикселей, не покинувших радиус за max_iter итераций (описательная величина, не входит в score)',
    'share of pixels that did not escape within max_iter iterations (descriptive, not part of the score)'
  ],
  'discovery.metric.dimension_r2': ['R² оценки D̂', 'R² of D̂'],
  'discovery.metric.dimension_r2.help': [
    'качество линейной регрессии log N(s) от log(1/s) в оценке размерности; высокий R² не гарантирует правильный наклон (описательная величина)',
    'quality of the log N(s) vs log(1/s) regression behind the dimension estimate; a high R² does not guarantee a correct slope (descriptive)'
  ],
  'discovery.metric.boundary_fraction': ['Доля границы', 'Boundary fraction'],
  'discovery.metric.boundary_fraction.help': [
    'доля пикселей кадра, лежащих на границе множества (пиксели множества, соседние с дополнением): сколько «края» в кадре; описательная величина, не входит в score',
    'share of frame pixels on the set boundary (set pixels next to the complement): how much "edge" the frame contains; descriptive, not part of the score'
  ],
  'discovery.notBeauty': [
    'Ни одна метрика не измеряет «красоту». Это численные свойства поля: высокий score означает лишь «больше структуры по выбранным критериям» и повод присмотреться, а не эстетическую или научную ценность.',
    'None of the metrics measures “beauty”. They are numerical properties of the field: a high score only means “more structure by the chosen criteria” and a reason to look closer, not aesthetic or scientific value.'
  ],
  'discovery.descriptive': ['описат.', 'descr.'],
  'discovery.compareShort': ['Сравнить', 'Compare'],
  'discovery.compareSelect': ['Добавить кандидата №{rank} в сравнение', 'Add candidate #{rank} to the comparison'],
  'discovery.compareHint2': [
    'Отметьте 2–4 кандидата, чтобы сравнить их рядом с таблицей метрик',
    'Tick 2–4 candidates to compare them side by side with a metric table'
  ],
  'discovery.compareFull': [
    'В сравнении уже {n} кандидата — снимите отметку с одного из них',
    'The comparison already holds {n} candidates — untick one first'
  ],
  'discovery.compareIntro': [
    'Отметьте до {n} кандидатов флажком «Сравнить», чтобы увидеть их рядом с таблицей всех метрик.',
    'Tick up to {n} candidates with “Compare” to see them side by side with a table of all metrics.'
  ],
  'discovery.compareTitle': ['Сравнение кандидатов', 'Candidate comparison'],
  'discovery.compareClear': ['Очистить', 'Clear'],
  'discovery.compareNeedTwo': ['Отметьте ещё хотя бы одного кандидата.', 'Tick at least one more candidate.'],
  'discovery.compareMetric': ['Метрика', 'Metric'],
  'discovery.compareRemove': ['Убрать кандидата №{rank} из сравнения', 'Remove candidate #{rank} from the comparison'],
  'discovery.compareNote': [
    'Выделено наибольшее значение score и взвешенных критериев — это «больше данного свойства», а не «лучше» или «красивее». Описательные величины не выделяются. D̂ — оценка box-counting на малом растре: смотрите на 95% доверительный интервал и число масштабов.',
    'The largest score and weighted-criterion values are highlighted — that means “more of this property”, not “better” or “more beautiful”. Descriptive values are not highlighted. D̂ is a box-counting estimate on a small raster: look at the 95% confidence interval and the number of scales.'
  ],
  'discovery.ciHint': [
    '95% доверительный интервал наклона регрессии по {n} масштабам; он отражает только разброс точек вокруг прямой, а не смещение оценки из-за малого растра',
    '95% confidence interval of the regression slope over {n} scales; it reflects only the scatter around the line, not the bias caused by the small raster'
  ]
};

export default discovery;
