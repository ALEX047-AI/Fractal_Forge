import type { Dict } from '../index';

const learning: Dict = {
  'learn.topics': ['Темы', 'Topics'],
  'learn.progress': ['Прочитано тем (хранится в этом браузере)', 'Topics read (stored in this browser)'],
  'learn.sideNote': [
    'Все примеры вычисляются тем же сервером, что и студия: это настоящие расчёты, а не анимации.',
    'All examples are computed by the same server as the Studio: real computations, not animations.'
  ],
  'learn.read': ['Прочитано', 'Read'],
  'learn.markRead': ['Отметить как прочитанное', 'Mark as read'],
  'learn.markUnread': ['Снять отметку', 'Mark as unread'],
  'learn.formulas': ['Формулы', 'Formulas'],
  'learn.interactive': ['Интерактивные примеры', 'Interactive examples'],
  'learn.prev': ['Назад', 'Previous'],
  'learn.next': ['Далее', 'Next'],

  'learn.orbit.title': ['Орбита точки zₙ₊₁ = zₙ² + c', 'Orbit of a point zₙ₊₁ = zₙ² + c'],
  'learn.orbit.radius2': ['пунктир: |z| = 2', 'dashed: |z| = 2'],
  'learn.orbit.hint': [
    'Щёлкните по изображению, чтобы выбрать c. Колесо — масштаб, перетаскивание — сдвиг.',
    'Click the image to pick c. Wheel zooms, drag pans.'
  ],
  'learn.orbit.bounded': ['ограничена: не вышла за радиус за {n} шагов', 'bounded: did not escape within {n} steps'],
  'learn.orbit.escaped': ['убежала на итерации {n}', 'escaped at iteration {n}'],
  'learn.orbit.boundedNote': [
    'Точка, вероятно, принадлежит множеству Мандельброта (проверено конечным числом шагов).',
    'The point probably belongs to the Mandelbrot set (checked with a finite number of steps).'
  ],
  'learn.orbit.escapedNote': [
    '|zₙ| превысил радиус выхода — точка не принадлежит множеству; номер итерации определяет цвет пикселя.',
    '|zₙ| exceeded the escape radius — the point is not in the set; the iteration number determines the pixel colour.'
  ],
  'learn.orbit.empty': [
    'Орбита ещё не выбрана. Попробуйте c = −1 (цикл периода 2) или c = 0.3 + 0.5i (убегает).',
    'No orbit yet. Try c = −1 (period-2 cycle) or c = 0.3 + 0.5i (escapes).'
  ],

  'learn.julia.title': ['Мандельброт ↔ Жюлиа', 'Mandelbrot ↔ Julia'],
  'learn.julia.left': ['Выберите c на множестве Мандельброта', 'Pick c on the Mandelbrot set'],
  'learn.julia.right': ['Множество Жюлиа для c = {c}', 'Julia set for c = {c}'],
  'learn.julia.rabbit': ['Кролик', 'Rabbit'],
  'learn.julia.dendrite': ['Дендрит (c = i)', 'Dendrite (c = i)'],
  'learn.julia.basilica': ['Базилика (c = −1)', 'Basilica (c = −1)'],
  'learn.julia.sanmarco': ['Сан-Марко (c = −0.75)', 'San Marco (c = −0.75)'],
  'learn.julia.siegel': ['Диск Зигеля', 'Siegel disk'],
  'learn.julia.dust': ['Пыль (c ∉ M)', 'Dust (c ∉ M)'],
  'learn.julia.inside': [
    'Орбита нуля ограничена {n} шагов: множество Жюлиа связно.',
    'The orbit of zero stays bounded for {n} steps: the Julia set is connected.'
  ],
  'learn.julia.outside': [
    'Орбита нуля убежала на шаге {n}: множество Жюлиа несвязно (канторова пыль).',
    'The orbit of zero escaped at step {n}: the Julia set is disconnected (Cantor dust).'
  ],

  'learn.rec.title': ['Глубина рекурсии', 'Recursion depth'],
  'learn.rec.depth': ['Шаг построения n', 'Construction step n'],
  'learn.rec.less': ['Уменьшить глубину', 'Decrease depth'],
  'learn.rec.more': ['Увеличить глубину', 'Increase depth'],
  'learn.rec.triangles': ['Треугольников', 'Triangles'],
  'learn.rec.squares': ['Квадратов', 'Squares'],
  'learn.rec.segments': ['Отрезков', 'Segments'],
  'learn.rec.scale': ['Масштаб элемента', 'Piece scale'],
  'learn.rec.area': ['Площадь (доля исходной)', 'Area (fraction of initial)'],
  'learn.rec.length': ['Длина (доля исходной)', 'Length (fraction of initial)'],
  'learn.rec.dimension': ['Размерность подобия', 'Similarity dimension'],
  'learn.rec.areaNote': ['Площадь стремится к нулю при n → ∞.', 'The area tends to zero as n → ∞.'],
  'learn.rec.lengthNote': ['Длина стремится к бесконечности при n → ∞.', 'The length tends to infinity as n → ∞.'],
  'learn.rec.rasterNote': [
    'Когда элементы становятся меньше пикселя, движок перестаёт добавлять уровни — изображение больше не меняется.',
    'Once pieces are smaller than a pixel the engine stops adding levels — the image no longer changes.'
  ],

  'learn.zoom.title': ['Вложенные увеличения', 'Nested magnifications'],
  'learn.zoom.target': ['Объект', 'Object'],
  'learn.zoom.exact': ['Серпинский: точное (×2)', 'Sierpinski: exact (×2)'],
  'learn.zoom.quasi': ['Мандельброт: приближённое (×4)', 'Mandelbrot: approximate (×4)'],
  'learn.zoom.level': ['Увеличение', 'Magnification'],
  'learn.zoom.anchor': ['Неподвижная точка', 'Fixed point'],
  'learn.zoom.exactNote': [
    'Каждое увеличение в 2 раза около вершины даёт в точности ту же картину: треугольник состоит из трёх своих копий с коэффициентом 1/2.',
    'Every ×2 magnification around the vertex gives exactly the same picture: the triangle consists of three copies of itself scaled by 1/2.'
  ],
  'learn.zoom.quasiNote': [
    'При увеличении к c ≈ −1.7549 через 3–4 шага появляется маленькая копия множества (мини-Мандельброт периода 3). Она похожа на целое, но не совпадает с ним: самоподобие приближённое.',
    'Zooming towards c ≈ −1.7549 reveals a small copy of the set (a period-3 mini-Mandelbrot) after 3–4 steps. It resembles the whole but is not identical: the self-similarity is approximate.'
  ],

  'learn.box.title': ['Box-counting на сервере', 'Server box-counting'],
  'learn.box.naturalTitle': ['Размерность «природных» фракталов', 'Dimension of “natural” fractals'],
  'learn.box.mask': ['Бинарная маска, по которой выполнен подсчёт', 'Binary mask used for counting'],
  'learn.box.resolution': ['Разрешение', 'Resolution'],
  'learn.box.fitMin': ['Мин. ячейка', 'Min. box'],
  'learn.box.auto': ['авто', 'auto'],
  'learn.box.run': ['Измерить', 'Measure'],
  'learn.box.running': ['Растеризация и подсчёт ячеек…', 'Rasterising and counting boxes…'],
  'learn.box.target': ['Что измеряется', 'Measured'],
  'learn.box.target.set': ['само множество', 'the set itself'],
  'learn.box.target.boundary': ['граница', 'the boundary'],
  'learn.box.target.exterior': ['внешняя область', 'the exterior'],
  'learn.box.estimate': ['Оценка D', 'Estimate D'],
  'learn.box.theory': ['Теория', 'Theory'],
  'learn.box.fitRange': ['аппроксимация по ячейкам {a}–{b} px', 'fit over boxes {a}–{b} px'],
  'learn.box.noTheory': [
    'Точного теоретического значения для этого множества в каталоге нет — результат только оценка.',
    'The catalogue has no exact theoretical value for this set — the result is only an estimate.'
  ],
  'learn.box.local': ['лок. наклон', 'local slope'],
  'learn.box.used': ['в fit', 'in fit'],
  'learn.box.idle': [
    'Нажмите «Измерить»: сервер построит маску выбранного разрешения и выполнит подсчёт.',
    'Press “Measure”: the server rasterises a mask at the chosen resolution and counts boxes.'
  ],
  'learn.box.caveat': [
    'Оценка не точна: она зависит от разрешения, диапазона ячеек и положения сетки. Сравните результаты при 256² и 2048² или с минимальной ячейкой 4 px.',
    'The estimate is not exact: it depends on resolution, the box range and grid placement. Compare 256² with 2048², or a minimum box of 4 px.'
  ],
  'learn.box.plot': [
    'График log N(s) от log(1/s) с линией регрессии',
    'Plot of log N(s) vs log(1/s) with the regression line'
  ],

  'learn.iter.title': ['max_iter и приближение границы', 'max_iter and the boundary approximation'],
  'learn.iter.inside': ['Доля «внутренних» пикселей', 'Fraction of “inside” pixels'],
  'learn.iter.area': ['Оценка площади по пикселям', 'Pixel-count area estimate'],
  'learn.iter.trueArea': ['Площадь M (лит. оценка)', 'Area of M (literature)'],
  'learn.iter.history': ['Измерения', 'Measurements'],
  'learn.iter.insideShort': ['внутри', 'inside'],
  'learn.iter.areaShort': ['площадь', 'area'],
  'learn.iter.note': [
    'Чем меньше max_iter, тем больше точек вблизи границы ошибочно считаются принадлежащими множеству. Оценка площади уменьшается с ростом max_iter, но остаётся выше истинной из-за конечного разрешения.',
    'The smaller max_iter, the more points near the boundary are wrongly counted as members. The area estimate decreases as max_iter grows but stays above the true value because of the finite resolution.'
  ],

  'learn.prec.title': ['Предел точности float64', 'float64 precision limit'],
  'learn.prec.zoom': ['Увеличение', 'Magnification'],
  'learn.prec.ok': ['точности достаточно', 'precision sufficient'],
  'learn.prec.limit': ['предел float64', 'float64 limit'],
  'learn.prec.pixel': ['Размер пикселя Δ', 'Pixel size Δ'],
  'learn.prec.ratio': ['Δ / (ε·|c|)', 'Δ / (ε·|c|)'],
  'learn.prec.okNote': [
    'Размер пикселя намного больше шага представимых чисел — координаты соседних пикселей различимы.',
    'The pixel size is much larger than the spacing of representable numbers — neighbouring pixels have distinct coordinates.'
  ],
  'learn.prec.limitNote': [
    'Пиксель сравним с шагом чисел float64: соседние пиксели получают одинаковые координаты, изображение распадается на блоки. Это не свойство фрактала, а ограничение арифметики.',
    'The pixel is comparable to the float64 spacing: neighbouring pixels get identical coordinates and the image breaks into blocks. This is a limitation of the arithmetic, not a property of the fractal.'
  ],
  'learn.prec.note': [
    'Глубже нужна повышенная точность. В Studio для Мандельброта и Жюлиа включается метод возмущений: опорная орбита считается точно, а отклонения пикселей — в float64 (проверено до span 10⁻²⁹⁰).',
    'Deeper zooms need higher precision. For Mandelbrot and Julia, Studio switches to perturbation: the reference orbit is exact and pixel deviations use float64 (verified down to span 1e-290).'
  ],

  'learn.ex.title': ['Четыре способа построить фрактал', 'Four ways to build a fractal'],
  'learn.ex.escape': ['Итерация отображения', 'Iterated map'],
  'learn.ex.escapeNote': [
    'Мандельброт: скорость убегания орбиты zₙ₊₁ = zₙ² + c.',
    'Mandelbrot: escape speed of zₙ₊₁ = zₙ² + c.'
  ],
  'learn.ex.newton': ['Численный метод', 'Numerical method'],
  'learn.ex.newtonNote': [
    'Бассейны метода Ньютона для z³ − 1: границы между ними фрактальны.',
    'Newton basins for z³ − 1: the boundaries between them are fractal.'
  ],
  'learn.ex.recursive': ['Рекурсивная геометрия', 'Recursive geometry'],
  'learn.ex.recursiveNote': [
    'Снежинка Коха: каждый отрезок заменяется четырьмя.',
    'Koch snowflake: every segment is replaced by four.'
  ],
  'learn.ex.ifs': ['Система итерированных функций', 'Iterated function system'],
  'learn.ex.ifsNote': [
    'Папоротник Барнсли: «игра в хаос» с четырьмя аффинными отображениями.',
    'Barnsley fern: the “chaos game” with four affine maps.'
  ],
  'learn.ex.reseed': [
    'Другое зерно генератора: точки другие, аттрактор тот же',
    'Different seed: different points, same attractor'
  ],

  'learn.dim.title': ['Теоретические размерности (каталог движка)', 'Theoretical dimensions (engine catalogue)'],
  'learn.dim.set': ['D множества', 'Set D'],
  'learn.dim.boundary': ['D границы', 'Boundary D'],
  'learn.dim.formula': ['Формула', 'Formula'],
  'learn.dim.open': ['Студия', 'Studio'],
  'learn.dim.note': [
    'Значения — точные размерности Хаусдорфа/подобия для идеальных (предельных) множеств. Изображение на экране — конечное приближение, поэтому измеренная оценка будет отличаться.',
    'Values are exact Hausdorff/similarity dimensions of the ideal (limit) sets. The on-screen image is a finite approximation, so a measured estimate will differ.'
  ]
};

export default learning;
