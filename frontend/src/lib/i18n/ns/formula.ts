import type { Dict } from '../index';

/** Formula Lab strings (prefix `flab.`). */
const formula: Dict = {
  // toolbar
  'flab.name': ['Название формулы', 'Formula name'],
  'flab.namePlaceholder': ['Название для библиотеки', 'Name for the library'],
  'flab.save': ['Сохранить', 'Save'],
  'flab.saveHint': [
    'Сохранить формулу, режим, параметры и c в библиотеку формул',
    'Save the formula, mode, parameters and c to the formula library'
  ],
  'flab.saveDisabledInvalid': ['Сохранять можно только корректную формулу', 'Only a valid formula can be saved'],
  'flab.saveDisabledName': ['Введите название формулы', 'Enter a formula name'],
  'flab.openStudio': ['Открыть в студии', 'Open in Studio'],
  'flab.openStudioHint': [
    'Перенести формулу, параметры и вид в проект и перейти в фрактальную студию',
    'Load the formula, parameters and view into the project and go to the Fractal Studio'
  ],
  'flab.openStudioDisabled': ['Сначала исправьте ошибку в формуле', 'Fix the formula error first'],
  'flab.openedInStudio': ['Формула загружена в проект', 'Formula loaded into the project'],
  'flab.resetView': ['Сбросить вид', 'Reset view'],
  'flab.resetViewHint': [
    'Вернуть стандартный вид для текущего режима',
    'Return to the default view for the current mode'
  ],
  'flab.sandbox': ['вычисление на сервере', 'computed on the server'],
  'flab.sandboxHint': [
    'Формула разбирается на сервере в синтаксическое дерево; из дерева генерируется JIT-ядро (Numba) или работает интерпретатор NumPy — текст формулы никогда не исполняется',
    'The server parses the formula into a syntax tree; a JIT kernel (Numba) is generated from the tree, or the NumPy interpreter runs — the formula text is never executed'
  ],

  // status
  'flab.status.valid': ['Формула корректна', 'Formula is valid'],
  'flab.status.invalid': ['Ошибка в формуле', 'Formula error'],
  'flab.status.checking': ['Проверка…', 'Checking…'],
  'flab.status.offline': ['Сервер не ответил', 'Server did not respond'],
  'flab.status.stale': ['Показан последний корректный вариант', 'Showing the last valid version'],
  'flab.stats': ['{ms} мс · внутри {inside}%', '{ms} ms · inside {inside}%'],
  'flab.statsCached': ['кэш', 'cache'],
  'flab.statsCompile': [' · компиляция {ms} мс', ' · compiled in {ms} ms'],
  'flab.engineJitHint': [
    'JIT: ядро Numba, сгенерированное из синтаксического дерева формулы (параллельно на всех ядрах CPU)',
    'JIT: a Numba kernel generated from the formula syntax tree (parallel on all CPU cores)'
  ],
  'flab.engineNumpyHint': [
    'NumPy: эталонный интерпретатор синтаксического дерева',
    'NumPy: the reference syntax-tree interpreter'
  ],
  'flab.engineFallbackHint': ['NumPy: JIT недоступен ({reason})', 'NumPy: JIT unavailable ({reason})'],

  // editor
  'flab.editor': ['Формула  z → f(z, c)', 'Formula  z → f(z, c)'],
  'flab.editorAria': ['Редактор формулы итерации', 'Iteration formula editor'],
  'flab.chars': ['{n}/{max} симв.', '{n}/{max} chars'],
  'flab.errorAt': ['позиция {n}', 'position {n}'],
  'flab.gotoError': ['Перейти к ошибке', 'Go to error'],
  'flab.addParamFromError': ['Добавить параметр «{name}»', 'Add parameter “{name}”'],
  'flab.highlighted': ['Разбор', 'Tokens'],
  'flab.didYouMean': ['Возможно, вы имели в виду:', 'Did you mean:'],
  'flab.replaceWith': ['Заменить «{a}» на «{b}»', 'Replace “{a}” with “{b}”'],
  'flab.fixImplicitMul': ['Вставить «*» (умножение пишется явно)', 'Insert “*” (multiplication is explicit)'],
  'flab.requestFailed': ['Не удалось проверить формулу: {msg}', 'Could not validate the formula: {msg}'],

  // analysis
  'flab.analysis': ['Анализ', 'Analysis'],
  'flab.canonical': ['Каноническая форма', 'Canonical form'],
  'flab.variables': ['Переменные', 'Variables'],
  'flab.functions': ['Функции', 'Functions'],
  'flab.nodes': ['Узлов дерева', 'Tree nodes'],
  'flab.degree': ['Степень по z', 'Degree in z'],
  'flab.degreeNone': ['не полином', 'not polynomial'],
  'flab.warnings': ['Предупреждения', 'Warnings'],
  'flab.unused': ['Неиспользуемые параметры: {list}', 'Unused parameters: {list}'],
  'flab.none': ['—', '—'],
  'flab.smoothNote': [
    'Сглаженная раскраска использует степень по z; для неполиномиальных формул счёт итераций целочисленный.',
    'Smooth colouring uses the degree in z; non-polynomial formulas get integer iteration counts.'
  ],

  // tabs
  'flab.tab.settings': ['Параметры', 'Settings'],
  'flab.tab.library': ['Библиотека', 'Library'],
  'flab.tab.reference': ['Справка', 'Reference'],

  // settings
  'flab.mode': ['Режим', 'Mode'],
  'flab.mode.mandelbrot': ['Мандельброт: z₀ = 0, c = пиксель', 'Mandelbrot: z₀ = 0, c = pixel'],
  'flab.mode.julia': ['Жюлиа: z₀ = пиксель, c фиксировано', 'Julia: z₀ = pixel, fixed c'],
  'flab.cParam': ['Константа c (Re, Im)', 'Constant c (Re, Im)'],
  'flab.maxIter': ['Макс. итераций', 'Max iterations'],
  'flab.escape': ['Радиус выхода', 'Escape radius'],
  'flab.escapeHint': ['Для exp, sin, cosh нужен большой радиус (50+)', 'exp, sin, cosh need a large radius (50+)'],
  'flab.params': ['Параметры формулы', 'Formula parameters'],
  'flab.paramsHint': [
    'Комплексные константы, которые можно использовать в формуле по имени. Не более 8.',
    'Complex constants usable in the formula by name. At most 8.'
  ],
  'flab.paramsEmpty': [
    'Параметров нет. Пример: добавьте «a» и используйте z^2 + a*conj(z) + c.',
    'No parameters. Example: add “a” and use z^2 + a*conj(z) + c.'
  ],
  'flab.param.name': ['Имя', 'Name'],
  'flab.param.re': ['Re', 'Re'],
  'flab.param.im': ['Im', 'Im'],
  'flab.param.add': ['Добавить', 'Add'],
  'flab.param.remove': ['Удалить параметр {name}', 'Remove parameter {name}'],
  'flab.param.unused': ['не используется', 'unused'],
  'flab.param.errEmpty': ['Введите имя параметра', 'Enter a parameter name'],
  'flab.param.errPattern': [
    'Имя: латинская буква, затем буквы a–z, цифры или _ (до 16 символов)',
    'Name: a lowercase letter followed by a–z, digits or _ (up to 16 chars)'
  ],
  'flab.param.errReserved': [
    'Имя занято функцией, константой или переменной',
    'The name is taken by a function, constant or variable'
  ],
  'flab.param.errDuplicate': ['Такой параметр уже есть', 'This parameter already exists'],
  'flab.param.errLimit': ['Не более 8 параметров', 'At most 8 parameters'],

  // library
  'flab.examples': ['Примеры', 'Examples'],
  'flab.examplesHint': [
    'Щелчок загружает формулу, режим, параметры и подходящий вид',
    'Click to load the formula, mode, parameters and a suitable view'
  ],
  'flab.saved': ['Мои формулы', 'My formulas'],
  'flab.savedEmpty': [
    'Сохранённых формул пока нет. Введите название в панели сверху и нажмите «Сохранить».',
    'No saved formulas yet. Enter a name in the toolbar and press “Save”.'
  ],
  'flab.load': ['Загрузить «{name}»', 'Load “{name}”'],
  'flab.deleteTitle': ['Удалить формулу «{name}»?', 'Delete formula “{name}”?'],
  'flab.deleted': ['Формула удалена', 'Formula deleted'],
  'flab.loaded': ['Загружено: {name}', 'Loaded: {name}'],
  'flab.searchExamples': ['Поиск по библиотеке', 'Search the library'],
  'flab.noExamplesFound': ['Ничего не найдено', 'Nothing found'],
  'flab.family.classic': ['Классические семейства', 'Classic families'],
  'flab.family.parametric': ['С параметрами формулы', 'With formula parameters'],
  'flab.family.rational': ['Рациональные отображения', 'Rational maps'],
  'flab.family.newton': ['В духе метода Ньютона', 'Newton-style'],
  'flab.family.exotic': ['Трансцендентные и экзотические', 'Transcendental and exotic'],
  'flab.family.other': ['Другие', 'Other'],
  'flab.modeShort.mandelbrot': ['Мандельброт', 'Mandelbrot'],
  'flab.modeShort.julia': ['Жюлиа', 'Julia'],
  'flab.loadingCatalog': ['Каталог ещё загружается…', 'Catalogue is still loading…'],

  // reference
  'flab.ref.syntax': ['Синтаксис', 'Syntax'],
  'flab.ref.ops': [
    'Операторы: + − * / ^ и скобки. Возведение в степень правоассоциативно: z^2^3 = z^(2^3).',
    'Operators: + − * / ^ and parentheses. Power is right-associative: z^2^3 = z^(2^3).'
  ],
  'flab.ref.precedence': [
    'Приоритет (от высшего): вызов функции и скобки → ^ → унарный ± → * / → + −. Поэтому −z^2 = −(z^2).',
    'Precedence (highest first): function calls and parentheses → ^ → unary ± → * / → + −. Hence −z^2 = −(z^2).'
  ],
  'flab.ref.numbers': [
    'Числа: 2, 0.5, .5, 1e-3. Мнимые литералы: 2i, 0.5i; одиночное i — мнимая единица.',
    'Numbers: 2, 0.5, .5, 1e-3. Imaginary literals: 2i, 0.5i; a bare i is the imaginary unit.'
  ],
  'flab.ref.unicode': [
    'Допускаются · × − ÷ ² ³ и **, а также запись «f(z) = …» — всё приводится к базовому виду.',
    'You may type · × − ÷ ² ³ and **, or “f(z) = …” — everything is normalised.'
  ],
  'flab.ref.implicit': ['Умножение пишется явно: 2*z, а не 2z.', 'Multiplication must be explicit: 2*z, not 2z.'],
  'flab.ref.variables': ['Переменные', 'Variables'],
  'flab.ref.constants': ['Константы', 'Constants'],
  'flab.ref.functions': ['Функции', 'Functions'],
  'flab.ref.insert': ['Вставить «{text}» в формулу', 'Insert “{text}” into the formula'],
  'flab.ref.safe': [
    'Формула разбирается на сервере в синтаксическое дерево с белым списком функций; текст формулы никогда не передаётся в eval/exec — JIT-код строится только из узлов дерева. Ограничения: до 300 символов, 200 лексем, 120 узлов дерева, вложенность до 32.',
    'The server parses the formula into a syntax tree with a whitelist of functions; the formula text never reaches eval/exec — JIT code is built only from tree nodes. Limits: up to 300 characters, 200 tokens, 120 tree nodes, nesting depth 32.'
  ],
  'flab.ref.complex': ['Комплексные числа: шпаргалка', 'Complex numbers: cheat sheet'],
  'flab.ref.complexHint': [
    'z = x + y·i. Щелчок вставляет выражение в формулу.',
    'z = x + y·i. Click to insert the expression into the formula.'
  ],
  'flab.cx.parts': [
    'z из вещественной и мнимой частей: re(z) = x, im(z) = y (оба возвращают вещественное число)',
    'z from its real and imaginary parts: re(z) = x, im(z) = y (both return real numbers)'
  ],
  'flab.cx.modulus': ['|z|² = x² + y²; abs возвращает вещественное число', '|z|² = x² + y²; abs returns a real number'],
  'flab.cx.normSquared': [
    'z·z̄ = |z|² — вещественное число (с нулевой мнимой частью)',
    'z·z̄ = |z|² — a real number (zero imaginary part)'
  ],
  'flab.cx.polar': [
    'Полярная форма r·e^(iθ) с r = |z|, θ = arg z ∈ (−π, π]',
    'Polar form r·e^(iθ) with r = |z|, θ = arg z ∈ (−π, π]'
  ],
  'flab.cx.euler': [
    'Формула Эйлера: e^(iπ) = −1, e^(iθ) = cos θ + i·sin θ',
    'Euler’s formula: e^(iπ) = −1, e^(iθ) = cos θ + i·sin θ'
  ],
  'flab.cx.log': [
    'Главная ветвь: log z = ln|z| + i·arg z; разрез по отрицательной вещественной полуоси, log 0 = −∞',
    'Principal branch: log z = ln|z| + i·arg z; branch cut along the negative real axis, log 0 = −∞'
  ],
  'flab.cx.sqrt': [
    'Главный корень: Re √z ≥ 0; разрез по отрицательной вещественной полуоси',
    'Principal root: Re √z ≥ 0; branch cut along the negative real axis'
  ],
  'flab.cx.intPower': [
    'Целые степени |k| ≤ 64 — точное повторное умножение (отрицательные — через 1/zᵏ)',
    'Integer powers |k| ≤ 64 use exact repeated multiplication (negative ones via 1/zᵏ)'
  ],
  'flab.cx.realPower': [
    'Нецелые и комплексные степени: z^w = e^(w·log z), главная ветвь; 0^w = 0 при w > 0',
    'Non-integer and complex powers: z^w = e^(w·log z), principal branch; 0^w = 0 for w > 0'
  ],
  'flab.cx.recip': [
    '1/z = z̄/|z|²; деление на 0 даёт ∞/NaN и точка считается ушедшей',
    '1/z = z̄/|z|²; division by 0 gives ∞/NaN and the point counts as escaped'
  ],
  'flab.cx.folding': [
    '«Складка» по осям: abs от частей ломает голоморфность (Burning Ship)',
    'Folding across the axes: abs of the parts breaks holomorphy (Burning Ship)'
  ],
  'flab.ref.engines': ['Вычислительные движки', 'Engines'],
  'flab.ref.engineJit': [
    'JIT (Numba): из проверенного синтаксического дерева генерируется параллельное ядро; первая отрисовка новой формы формулы включает компиляцию (~1–3 с), затем ядро берётся из кэша. Смена чисел и параметров не требует перекомпиляции.',
    'JIT (Numba): a parallel kernel is generated from the validated syntax tree; the first render of a new formula shape includes compilation (~1–3 s), later renders reuse the cached kernel. Changing numbers or parameters does not recompile.'
  ],
  'flab.ref.engineNumpy': [
    'NumPy: эталонный интерпретатор дерева; используется, если Numba недоступна или компиляция не удалась.',
    'NumPy: the reference tree interpreter; used when Numba is unavailable or compilation fails.'
  ],
  'flab.ref.engineExact': [
    'Для полиномиальных и рациональных формул, exp, sqrt, abs/re/im/arg JIT повторяет результат NumPy бит в бит; sin, cos, log и нецелые степени могут отличаться в последних знаках, что меняет счёт итераций лишь в единичных граничных пикселях.',
    'For polynomial and rational formulas, exp, sqrt, abs/re/im/arg the JIT reproduces NumPy bit for bit; sin, cos, log and non-integer powers may differ in the last digits, which changes iteration counts only on isolated boundary pixels.'
  ],

  'flab.var.z': ['текущее значение итерации', 'current iterate'],
  'flab.var.c': [
    'параметр: пиксель (Мандельброт) или константа (Жюлиа)',
    'parameter: the pixel (Mandelbrot) or the constant (Julia)'
  ],
  'flab.var.pixel': ['координата пикселя в обоих режимах', 'pixel coordinate in both modes'],
  'flab.const.i': ['мнимая единица, i² = −1', 'imaginary unit, i² = −1'],
  'flab.const.pi': ['π ≈ 3.14159', 'π ≈ 3.14159'],
  'flab.const.e': ['основание натурального логарифма ≈ 2.71828', 'base of the natural logarithm ≈ 2.71828'],
  'flab.fn.sin': ['синус', 'sine'],
  'flab.fn.cos': ['косинус', 'cosine'],
  'flab.fn.tan': ['тангенс', 'tangent'],
  'flab.fn.sinh': ['гиперболический синус', 'hyperbolic sine'],
  'flab.fn.cosh': ['гиперболический косинус', 'hyperbolic cosine'],
  'flab.fn.tanh': ['гиперболический тангенс', 'hyperbolic tangent'],
  'flab.fn.exp': ['экспонента eᶻ', 'exponential eᶻ'],
  'flab.fn.log': ['главная ветвь натурального логарифма', 'principal natural logarithm'],
  'flab.fn.sqrt': ['главный квадратный корень', 'principal square root'],
  'flab.fn.abs': ['модуль |z| (вещественный)', 'modulus |z| (real)'],
  'flab.fn.conj': ['комплексное сопряжение', 'complex conjugate'],
  'flab.fn.re': ['вещественная часть', 'real part'],
  'flab.fn.im': ['мнимая часть (как вещественное число)', 'imaginary part (as a real number)'],
  'flab.fn.arg': ['аргумент (угол) в (−π, π]', 'argument (angle) in (−π, π]'],
  'flab.fn.recip': ['обратное значение 1/z', 'reciprocal 1/z'],
  'flab.fn.pow': ['pow(a, b) = a^b', 'pow(a, b) = a^b'],

  // preview
  'flab.preview': ['Предпросмотр', 'Preview'],
  'flab.previewHint': [
    'Колесо — масштаб, перетаскивание — сдвиг, двойной щелчок — приближение',
    'Wheel zooms, drag pans, double-click zooms in'
  ],
  'flab.noPreview': ['Нет корректной формулы для предпросмотра', 'No valid formula to preview yet'],

  // checked locally before the request (same wording as the server message formula_too_long)
  'flab.srv.tooLong': ['Формула длиннее {n} символов', 'The formula is longer than {n} characters']
};

export default formula;
