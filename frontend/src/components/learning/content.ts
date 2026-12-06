/**
 * Learning Center content. Texts are [ru, en] pairs; formulas are plain Unicode
 * (identical in both languages). Each topic lists the interactive demos that
 * are wired to the real FractalForge engine.
 */
export type Pair = [string, string];

/** localStorage key for the per-browser reading progress. */
export const READ_KEY = 'fractalforge.learn.read';

export type DemoId =
  | 'examples'
  | 'zoom'
  | 'orbit'
  | 'recursion'
  | 'julia'
  | 'dimtable'
  | 'boxcount'
  | 'iterations'
  | 'precision'
  | 'natural';

export interface Topic {
  id: string;
  title: Pair;
  summary: Pair;
  body: Pair[];
  formulas: string[];
  demos: DemoId[];
}

export const TOPICS: Topic[] = [
  {
    id: 'intro',
    title: ['Что такое фрактал', 'What is a fractal'],
    summary: ['Множества со структурой на всех масштабах', 'Sets with structure at every scale'],
    body: [
      [
        'Фрактал — это множество, у которого при увеличении снова и снова появляются новые детали. Термин ввёл Бенуа Мандельброт (1975). Строгого единого определения нет; обычно называют несколько признаков: детали на сколь угодно малых масштабах, (точное или приближённое) самоподобие и фрактальная размерность, превышающая топологическую.',
        'A fractal is a set that keeps revealing new detail as you magnify it. The term was coined by Benoit Mandelbrot (1975). There is no single rigorous definition; one usually lists several properties: detail at arbitrarily small scales, (exact or approximate) self-similarity, and a fractal dimension that exceeds the topological one.'
      ],
      [
        'Фракталы возникают тремя основными способами: итерацией отображений комплексной плоскости (Мандельброт, Жюлиа, Ньютон), рекурсивной геометрической конструкцией (Серпинский, Кох) и системами итерированных функций — набором сжимающих отображений, применяемых случайно или детерминированно (папоротник Барнсли).',
        'Fractals arise in three main ways: by iterating maps of the complex plane (Mandelbrot, Julia, Newton), by recursive geometric construction (Sierpinski, Koch), and by iterated function systems — a set of contracting maps applied randomly or deterministically (Barnsley fern).'
      ],
      [
        'Любое изображение фрактала на экране — приближение: компьютер вычисляет конечное число итераций в конечном числе пикселей с конечной точностью чисел. Об этом — тема «Численные методы».',
        'Every on-screen fractal image is an approximation: the computer evaluates a finite number of iterations at a finite number of pixels with finite-precision numbers. See the topic “Numerical methods”.'
      ]
    ],
    formulas: ['zₙ₊₁ = zₙ² + c', 'Sierpinski: S = f₁(S) ∪ f₂(S) ∪ f₃(S),  fᵢ(x) = (x + vᵢ)/2'],
    demos: ['examples']
  },
  {
    id: 'selfsim',
    title: ['Самоподобие', 'Self-similarity'],
    summary: ['Часть похожа на целое', 'A part resembles the whole'],
    body: [
      [
        'Множество называют строго самоподобным, если оно составлено из уменьшенных точных копий самого себя. Треугольник Серпинского состоит из трёх копий, уменьшенных в 2 раза; кривая Коха — из четырёх копий, уменьшенных в 3 раза. Увеличение в 2 раза около вершины треугольника Серпинского даёт в точности ту же картину.',
        'A set is strictly self-similar if it consists of scaled-down exact copies of itself. The Sierpinski triangle is made of three copies scaled by 1/2; the Koch curve of four copies scaled by 1/3. Magnifying the Sierpinski triangle by 2 around a vertex reproduces exactly the same picture.'
      ],
      [
        'Множество Мандельброта самоподобно лишь приближённо (квазисамоподобие): в нём бесконечно много маленьких копий («мини-Мандельбротов»), но они слегка искажены и окружены разными узорами. Около некоторых точек границы (точки Мисюревича) картина асимптотически повторяется при увеличении в определённое комплексное число раз.',
        'The Mandelbrot set is only approximately self-similar (quasi-self-similar): it contains infinitely many small copies (“mini-Mandelbrots”), but they are slightly distorted and surrounded by different decorations. Near some boundary points (Misiurewicz points) the picture repeats asymptotically when magnified by a specific complex factor.'
      ],
      [
        'В примере справа каждое нажатие увеличивает вид в выбранное число раз вокруг фиксированной точки. Сравните ряд вложенных видов: у Серпинского они совпадают, у Мандельброта при увеличении к c ≈ −1.7549 через несколько шагов появляется маленькая копия всего множества.',
        'In the example each click magnifies the view by the chosen factor around a fixed point. Compare the row of nested views: for Sierpinski they coincide, for Mandelbrot zooming towards c ≈ −1.7549 reveals a small copy of the whole set after a few steps.'
      ]
    ],
    formulas: ['S = ⋃ᵢ fᵢ(S),  fᵢ — сжатия / contractions', 'N копий с коэффициентом r ⇒ D = log N / log(1/r)'],
    demos: ['zoom']
  },
  {
    id: 'complex',
    title: ['Комплексные числа', 'Complex numbers'],
    summary: ['Точки плоскости, которые можно умножать', 'Points of the plane you can multiply'],
    body: [
      [
        'Комплексное число z = x + iy, где i² = −1, удобно представлять точкой (x, y) плоскости: x — вещественная часть (горизонтальная ось), y — мнимая (вертикальная ось, направлена вверх). Модуль |z| = √(x² + y²) — расстояние до нуля, аргумент arg z — угол с положительной вещественной осью.',
        'A complex number z = x + iy with i² = −1 is conveniently drawn as the point (x, y) of the plane: x is the real part (horizontal axis), y the imaginary part (vertical axis, pointing up). The modulus |z| = √(x² + y²) is the distance to zero, the argument arg z is the angle to the positive real axis.'
      ],
      [
        'Сложение — это сдвиг на вектор. Умножение перемножает модули и складывает аргументы. Поэтому возведение в квадрат z ↦ z² удваивает угол и возводит расстояние в квадрат: точки с |z| < 1 приближаются к нулю, с |z| > 1 — удаляются. Итерация z ↦ z² + c сочетает этот поворот-растяжение со сдвигом на c — отсюда и сложная динамика.',
        'Addition is a translation. Multiplication multiplies moduli and adds arguments. Hence squaring z ↦ z² doubles the angle and squares the distance: points with |z| < 1 move towards zero, points with |z| > 1 move away. The iteration z ↦ z² + c combines this rotate-and-stretch with a shift by c — which is where the complicated dynamics comes from.'
      ],
      [
        'Щёлкните по изображению в примере: сервер вычислит последовательность z₀ = 0, z₁ = c, z₂ = c² + c, … для выбранной точки c и вернёт орбиту — ломаная на рисунке. Видно, как точка вращается и либо остаётся в ограниченной области, либо уходит за радиус выхода.',
        'Click the image in the example: the server computes z₀ = 0, z₁ = c, z₂ = c² + c, … for the chosen point c and returns its orbit — the polyline in the picture. You can see the point rotate and either stay in a bounded region or leave the escape radius.'
      ]
    ],
    formulas: ['z = x + iy = r·e^{iφ}', 'z·w: |z·w| = |z|·|w|,  arg(z·w) = arg z + arg w', 'z² = (x² − y²) + i·2xy'],
    demos: ['orbit']
  },
  {
    id: 'recursion',
    title: ['Рекурсия', 'Recursion'],
    summary: ['Правило, применённое к собственному результату', 'A rule applied to its own result'],
    body: [
      [
        'Геометрические фракталы строятся рекурсивно: берём фигуру, заменяем каждую её часть уменьшенной копией исходного шаблона и повторяем. После n шагов треугольник Серпинского состоит из 3ⁿ треугольников со стороной 2⁻ⁿ, а кривая Коха — из 4ⁿ отрезков длины 3⁻ⁿ.',
        'Geometric fractals are built recursively: take a shape, replace each part by a scaled copy of the template, and repeat. After n steps the Sierpinski triangle consists of 3ⁿ triangles of side 2⁻ⁿ and the Koch curve of 4ⁿ segments of length 3⁻ⁿ.'
      ],
      [
        'Сам фрактал — предел этой последовательности при n → ∞. Площадь треугольника Серпинского стремится к нулю ((3/4)ⁿ), а длина кривой Коха — к бесконечности ((4/3)ⁿ), хотя кривая остаётся в ограниченной области. Такие «парадоксы» и приводят к понятию дробной размерности.',
        'The fractal itself is the limit of this sequence as n → ∞. The area of the Sierpinski triangle tends to zero ((3/4)ⁿ) while the length of the Koch curve tends to infinity ((4/3)ⁿ), although the curve stays in a bounded region. Such “paradoxes” lead to the notion of fractional dimension.'
      ],
      [
        'Ограничение растра: когда элементы становятся меньше пикселя, дальнейшие уровни не видны. Движок FractalForge сам ограничивает эффективную глубину уровнем, при котором ячейки ещё не меньше пикселя, — иначе точечная выборка «теряла» бы части множества.',
        'Raster limitation: once the pieces are smaller than a pixel, further levels are invisible. The FractalForge engine caps the effective depth at the level whose cells are still at least one pixel wide — otherwise point sampling would “lose” parts of the set.'
      ]
    ],
    formulas: ['Sierpinski: Nₙ = 3ⁿ,  Aₙ = (3/4)ⁿ·A₀', 'Koch: Nₙ = 3·4ⁿ,  Lₙ = (4/3)ⁿ·L₀'],
    demos: ['recursion']
  },
  {
    id: 'mandelbrot',
    title: ['Множество Мандельброта', 'The Mandelbrot set'],
    summary: ['Параметры c, при которых орбита нуля ограничена', 'Parameters c whose orbit of zero stays bounded'],
    body: [
      [
        'Множество Мандельброта M — это все комплексные c, для которых последовательность z₀ = 0, zₙ₊₁ = zₙ² + c остаётся ограниченной. Доказано, что если однажды |zₙ| > 2, то последовательность уходит в бесконечность, поэтому радиус 2 (в движке — радиус выхода, по умолчанию 4) служит критерием «убегания».',
        'The Mandelbrot set M consists of all complex c for which the sequence z₀ = 0, zₙ₊₁ = zₙ² + c stays bounded. It is proven that once |zₙ| > 2 the sequence diverges, so radius 2 (in the engine the escape radius, 4 by default) serves as the escape criterion.'
      ],
      [
        'Алгоритм escape-time: для каждого пикселя считаем итерации до выхода за радиус или до max_iter. Цвет снаружи кодирует скорость убегания (сглаженное число итераций ν = n + 1 − log₂ log|zₙ|), а пиксели, не убежавшие за max_iter, считаются принадлежащими M и закрашиваются цветом внутренности.',
        'The escape-time algorithm: for every pixel count iterations until the orbit leaves the radius or max_iter is reached. Exterior colour encodes the escape speed (smoothed count ν = n + 1 − log₂ log|zₙ|), and pixels that did not escape within max_iter are treated as members of M and painted with the interior colour.'
      ],
      [
        'Главная кардиоида — параметры с притягивающей неподвижной точкой; круг слева (центр −1, радиус 1/4) — притягивающий цикл периода 2. Граница M имеет хаусдорфову размерность 2 (Шишикура, 1998). Щёлкните по изображению, чтобы увидеть орбиту выбранной точки.',
        'The main cardioid contains parameters with an attracting fixed point; the disc on the left (centre −1, radius 1/4) has an attracting 2-cycle. The boundary of M has Hausdorff dimension 2 (Shishikura, 1998). Click the image to see the orbit of a point.'
      ]
    ],
    formulas: [
      'M = { c ∈ ℂ : sup |zₙ| < ∞ },  z₀ = 0,  zₙ₊₁ = zₙ² + c',
      '|zₙ| > 2 ⇒ zₙ → ∞',
      'ν = n + 1 − log₂(log |zₙ|)'
    ],
    demos: ['orbit']
  },
  {
    id: 'julia',
    title: ['Множества Жюлиа', 'Julia sets'],
    summary: ['Фиксируем c, меняем начальную точку', 'Fix c, vary the starting point'],
    body: [
      [
        'Для фиксированного параметра c заполненное множество Жюлиа K_c — это начальные точки z₀, орбиты которых при zₙ₊₁ = zₙ² + c остаются ограниченными; множество Жюлиа J_c — его граница. Формула та же, что у Мандельброта, но роли меняются: там c меняется по плоскости, а z₀ = 0.',
        'For a fixed parameter c the filled Julia set K_c consists of starting points z₀ whose orbits under zₙ₊₁ = zₙ² + c stay bounded; the Julia set J_c is its boundary. The formula is the same as for Mandelbrot, but the roles swap: there c varies over the plane while z₀ = 0.'
      ],
      [
        'Связь: J_c связно тогда и только тогда, когда c ∈ M (теорема Фату–Жюлиа). Если c вне M, множество Жюлиа распадается в «пыль» Кантора. Точки внутри кардиоиды дают «пухлые» множества, c = i — дендрит без внутренних точек, c ≈ −0.123 + 0.745i — «кролик Дуади».',
        'The connection: J_c is connected if and only if c ∈ M (Fatou–Julia theorem). If c is outside M, the Julia set shatters into Cantor dust. Parameters inside the cardioid give “plump” sets, c = i gives a dendrite without interior, c ≈ −0.123 + 0.745i the “Douady rabbit”.'
      ],
      [
        'Выберите c щелчком по малому изображению Мандельброта — справа сервер построит множество Жюлиа для этого c и проверит, принадлежит ли c множеству M (по орбите нуля).',
        'Pick c by clicking the small Mandelbrot image — the server renders the Julia set for that c on the right and checks whether c belongs to M (via the orbit of zero).'
      ]
    ],
    formulas: ['K_c = { z₀ : sup |zₙ| < ∞ },  zₙ₊₁ = zₙ² + c', 'J_c связно ⇔ c ∈ M  /  J_c connected ⇔ c ∈ M'],
    demos: ['julia']
  },
  {
    id: 'dimension',
    title: ['Фрактальная размерность', 'Fractal dimension'],
    summary: ['Как количество деталей растёт с масштабом', 'How detail grows with scale'],
    body: [
      [
        'Для отрезка, квадрата и куба при уменьшении масштаба в k раз число копий растёт как k¹, k², k³ — показатель и есть размерность. Для самоподобного множества из N копий с коэффициентом r размерность подобия D = log N / log(1/r). Для Серпинского D = log 3 / log 2 ≈ 1.585, для кривой Коха D = log 4 / log 3 ≈ 1.262.',
        'For a segment, a square and a cube, shrinking the scale by k multiplies the number of copies by k¹, k², k³ — the exponent is the dimension. For a self-similar set made of N copies scaled by r the similarity dimension is D = log N / log(1/r). For Sierpinski D = log 3 / log 2 ≈ 1.585, for the Koch curve D = log 4 / log 3 ≈ 1.262.'
      ],
      [
        'Существует несколько неэквивалентных определений: размерность Хаусдорфа, размерность Минковского (box-counting), информационная и др. Для строго самоподобных множеств с условием открытого множества они совпадают с размерностью подобия; в общем случае могут различаться.',
        'There are several non-equivalent definitions: Hausdorff dimension, Minkowski (box-counting) dimension, information dimension and others. For strictly self-similar sets satisfying the open set condition they coincide with the similarity dimension; in general they can differ.'
      ],
      [
        'Таблица ниже взята из каталога движка: это теоретические значения для встроенных семейств. Для множества Мандельброта известна размерность границы (2), но не простая формула.',
        'The table below comes from the engine catalogue: theoretical values for the built-in families. For the Mandelbrot set the boundary dimension (2) is known, but not a simple formula.'
      ]
    ],
    formulas: ['D = log N / log(1/r)', 'D_box = lim_{s→0} log N(s) / log(1/s)'],
    demos: ['dimtable', 'recursion']
  },
  {
    id: 'boxcount',
    title: ['Подсчёт ячеек (box-counting)', 'Box-counting'],
    summary: ['Оценка размерности по изображению', 'Estimating dimension from an image'],
    body: [
      [
        'Метод box-counting: покрываем изображение сеткой квадратов со стороной s пикселей и считаем N(s) — число квадратов, содержащих хотя бы один пиксель множества. Для фрактала N(s) ≈ C·s^(−D), поэтому D — наклон прямой на графике log N(s) от log(1/s), который находится методом наименьших квадратов.',
        'Box-counting: cover the image with a grid of squares of side s pixels and count N(s), the number of squares containing at least one pixel of the set. For a fractal N(s) ≈ C·s^(−D), so D is the slope of log N(s) versus log(1/s), found by least squares.'
      ],
      [
        'Результат — оценка, а не точное значение. Она зависит от разрешения растра, диапазона масштабов в аппроксимации, положения сетки и того, что именно измеряется (само множество или его граница). На самых мелких ячейках растр «утончает» множество, на самых крупных ячеек слишком мало — поэтому полезно ограничить диапазон и смотреть на локальные наклоны.',
        'The result is an estimate, not an exact value. It depends on raster resolution, the range of scales used in the fit, the grid offset and what is measured (the set itself or its boundary). At the smallest boxes the raster thins the set, at the largest there are too few boxes — so it helps to restrict the fit range and look at the local slopes.'
      ],
      [
        'Пример запускает настоящий расчёт на сервере (POST /api/research/measure) и показывает оценку D, 95 % доверительный интервал, R² и таблицу N(s). Полные эксперименты (серии разрешений, сравнение, экспорт CSV) — в разделе «Исследования».',
        'The example runs the real server computation (POST /api/research/measure) and shows the estimate D, the 95 % confidence interval, R² and the N(s) table. Full experiments (resolution series, comparison, CSV export) are in the Research Lab.'
      ]
    ],
    formulas: ['N(s) ≈ C · s^(−D)', 'log N(s) = D · log(1/s) + log C'],
    demos: ['boxcount']
  },
  {
    id: 'numerics',
    title: ['Численные методы и их пределы', 'Numerical methods and their limits'],
    summary: ['float64, конечное max_iter и растр', 'float64, finite max_iter and the raster'],
    body: [
      [
        'Конечное число итераций. Пиксель считается принадлежащим множеству, если орбита не убежала за max_iter шагов. Точки вблизи границы убегают очень медленно, поэтому при малом max_iter изображение «толще» настоящего множества; с ростом max_iter доля «внутренних» пикселей уменьшается и стремится к истинной площади.',
        'Finite iteration count. A pixel is treated as a member if its orbit has not escaped within max_iter steps. Points near the boundary escape very slowly, so with a small max_iter the picture is “fatter” than the true set; as max_iter grows the fraction of “inside” pixels decreases towards the true area.'
      ],
      [
        'Точность float64. Движок использует 64-битные числа с плавающей точкой (≈ 15–16 значащих десятичных цифр, машинный эпсилон ε ≈ 2.2·10⁻¹⁶). Когда размер пикселя становится сравним с ε·|c|, соседние пиксели получают одинаковые координаты — изображение распадается на блоки. На практике это наступает около увеличения 10¹³–10¹⁴ относительно полного вида. Для более глубоких увеличений нужны произвольная точность или теория возмущений; в этой версии они не реализованы, и интерфейс предупреждает о пределе.',
        'float64 precision. The engine uses 64-bit floating point (≈ 15–16 significant decimal digits, machine epsilon ε ≈ 2.2·10⁻¹⁶). When the pixel size becomes comparable to ε·|c|, neighbouring pixels get identical coordinates and the image breaks into blocks. In practice this happens around 10¹³–10¹⁴× magnification of the full view. Deeper zooms need arbitrary precision or perturbation theory; they are not implemented in this version, and the interface warns about the limit.'
      ],
      [
        'Растр. Изображение — выборка в центрах пикселей: структуры мельче пикселя теряются или дают муар. Сглаживание (supersampling) усредняет несколько выборок на пиксель, но не добавляет информации о деталях меньше субпикселя.',
        'Raster. The image samples pixel centres: structures smaller than a pixel are lost or alias. Supersampling averages several samples per pixel but cannot add information about sub-sample detail.'
      ]
    ],
    formulas: ['ε (float64) = 2⁻⁵² ≈ 2.2·10⁻¹⁶', 'пиксель / pixel: Δ = span / width ≫ ε·|c|'],
    demos: ['iterations', 'precision']
  },
  {
    id: 'applications',
    title: ['Применения', 'Applications'],
    summary: ['Где фракталы встречаются на практике', 'Where fractals appear in practice'],
    body: [
      [
        'Природа: береговые линии, речные сети, кроны деревьев, бронхи и кровеносные сосуды обладают статистическим самоподобием в ограниченном диапазоне масштабов. Ричардсон и Мандельброт показали, что измеряемая длина побережья растёт при уменьшении «линейки» — это и есть проявление размерности D > 1.',
        'Nature: coastlines, river networks, tree crowns, bronchi and blood vessels show statistical self-similarity over a limited range of scales. Richardson and Mandelbrot showed that the measured length of a coastline grows as the “ruler” gets shorter — a manifestation of a dimension D > 1.'
      ],
      [
        'Техника и наука: фрактальные антенны (компактные многодиапазонные), сжатие изображений на основе IFS, генерация ландшафтов и текстур в компьютерной графике, анализ шероховатости поверхностей и пористых материалов, оценка сложности сигналов и медицинских изображений по фрактальной размерности.',
        'Engineering and science: fractal antennas (compact, multi-band), IFS-based image compression, procedural terrain and texture generation in computer graphics, analysis of surface roughness and porous materials, and complexity measures of signals and medical images via fractal dimension.'
      ],
      [
        'Важно: у реальных объектов самоподобие существует лишь в конечном диапазоне масштабов, а оценка размерности зависит от метода и разрешения. Пример ниже измеряет «природоподобные» фракталы — папоротник Барнсли и кривую дракона — тем же методом, что применяется к фотографиям в разделе «Исследования».',
        'Note: real objects are self-similar only over a finite range of scales, and the dimension estimate depends on the method and resolution. The example below measures “nature-like” fractals — the Barnsley fern and the dragon curve — with the same method the Research Lab applies to photographs.'
      ]
    ],
    formulas: ['L(ε) ∝ ε^(1−D)  (Richardson)', 'IFS: A = ⋃ᵢ wᵢ(A)'],
    demos: ['natural']
  }
];

export function topicById(id: string | null | undefined): Topic {
  return TOPICS.find((t) => t.id === id) || TOPICS[0];
}
