import type { Dict } from '../index';

const studio3d: Dict = {
  's3d.title': ['3D-студия', '3D Studio'],
  's3d.aria': [
    '3D-вид: перетаскивание — вращение камеры, колесо — расстояние, двойной щелчок — сброс; стрелки, +/− и R с клавиатуры',
    '3D view: drag orbits the camera, wheel changes distance, double-click resets; arrows, +/− and R on the keyboard'
  ],
  's3d.controlsHint': [
    'Перетаскивание — орбита · колесо — расстояние · двойной щелчок — сброс',
    'Drag — orbit · wheel — distance · double-click — reset'
  ],
  's3d.presets': ['Пресеты', 'Presets'],
  's3d.preset.classic8': ['Классический Mandelbulb, n = 8', 'Classic Mandelbulb, p = 8'],
  's3d.preset.p4': ['Mandelbulb, n = 4', 'Mandelbulb, p = 4'],
  's3d.preset.p2': ['Mandelbulb, n = 2', 'Mandelbulb, p = 2'],
  's3d.preset.p12': ['Mandelbulb, n = 12', 'Mandelbulb, p = 12'],
  's3d.preset.closeup': ['Крупный план поверхности, n = 8', 'Surface close-up, p = 8'],
  's3d.preset.menger4': ['Губка Менгера, уровень 4', 'Menger sponge, level 4'],
  's3d.preset.mengerClose': ['Губка Менгера, уровень 5 (вблизи)', 'Menger sponge, level 5 (close)'],
  's3d.engine.cpu': ['CPU (сервер)', 'CPU (server)'],
  's3d.interactive': ['интерактивно', 'interactive'],
  's3d.frameTime': ['кадр', 'frame'],
  's3d.stepsShort': ['шагов', 'steps'],

  's3d.save': ['Сохранить PNG', 'Save PNG'],
  's3d.saveHint': ['Сохранить текущий вид в полном качестве (PNG)', 'Save the current view at full quality (PNG)'],
  's3d.saved': ['PNG сохранён', 'PNG saved'],
  's3d.saveFailed': ['Не удалось получить изображение с холста', 'Could not read the image from the canvas'],
  's3d.retry': ['Повторить WebGL', 'Retry WebGL'],
  's3d.retryHint': [
    'Создать новый WebGL-контекст и снова скомпилировать шейдер',
    'Create a new WebGL context and compile the shader again'
  ],

  's3d.sec.object': ['Объект', 'Object'],
  's3d.sec.camera': ['Камера', 'Camera'],
  's3d.sec.quality': ['Качество и нагрузка', 'Quality and load'],
  's3d.sec.light': ['Освещение', 'Lighting'],
  's3d.sec.color': ['Цвет', 'Colour'],
  's3d.resetAll': ['Сбросить все настройки 3D', 'Reset all 3D settings'],
  's3d.resetCamera': ['Сбросить камеру', 'Reset camera'],
  's3d.shape': ['Форма', 'Shape'],
  's3d.shape.mandelbulb': ['Mandelbulb', 'Mandelbulb'],
  's3d.shape.menger': ['Губка Менгера', 'Menger sponge'],
  's3d.power': ['Степень n', 'Power n'],
  's3d.iterations': ['Итерации', 'Iterations'],
  's3d.bailout': ['Радиус выхода', 'Bailout radius'],
  's3d.bailoutCpu': [
    'CPU-рендер сервера использует фиксированный радиус 2',
    'The server CPU renderer uses a fixed radius of 2'
  ],
  's3d.level': ['Уровень рекурсии', 'Recursion level'],
  's3d.formula.bulb': [
    'vₖ₊₁ = vₖⁿ + c (Уайт–Нилэндер), DE = ½·ln r·r / dr',
    'vₖ₊₁ = vₖⁿ + c (White–Nylander), DE = ½·ln r·r / dr'
  ],
  's3d.formula.menger': [
    'Куб [−1, 1]³ минус крестообразные отверстия каждого уровня; размерность ln 20 / ln 3 ≈ 2,727',
    'Cube [−1, 1]³ minus the cross-shaped holes of each level; dimension ln 20 / ln 3 ≈ 2.727'
  ],

  's3d.yaw': ['Азимут (yaw)', 'Yaw'],
  's3d.pitch': ['Наклон (pitch)', 'Pitch'],
  's3d.distance': ['Расстояние', 'Distance'],
  's3d.fov': ['Угол обзора', 'Field of view'],

  's3d.maxSteps': ['Макс. шагов луча', 'Max ray steps'],
  's3d.epsilon': ['Точность поверхности ε', 'Surface epsilon ε'],
  's3d.epsilonHint': [
    'Порог попадания: d < ε·max(t, 1). Меньше — больше деталей и шагов',
    'Hit threshold: d < ε·max(t, 1). Smaller means more detail and more steps'
  ],
  's3d.renderScale': ['Масштаб рендера', 'Render scale'],
  's3d.adaptive': ['Снижать разрешение при вращении', 'Lower resolution while moving'],
  's3d.adaptiveHint': [
    'Ограничение нагрузки: во время перетаскивания разрешение подбирается под ~30 кадров/с, в покое — полный кадр',
    'Load limiting: while dragging the resolution adapts to ~30 fps; when idle a full-quality frame is drawn'
  ],

  's3d.lightAz': ['Азимут света', 'Light azimuth'],
  's3d.lightEl': ['Высота света', 'Light elevation'],
  's3d.ambient': ['Фоновый свет', 'Ambient'],
  's3d.diffuse': ['Рассеянный', 'Diffuse'],
  's3d.specular': ['Блик', 'Specular'],
  's3d.ao': ['Затенение (AO)', 'Ambient occlusion'],
  's3d.aoHint': [
    'AO по числу шагов луча: 1 − (шаги/макс)^0,6 — как в CPU-рендере',
    'Step-count AO: 1 − (steps/max)^0.6 — same as the CPU renderer'
  ],
  's3d.aoStrength': ['Сила AO', 'AO strength'],
  's3d.shadows': ['Мягкие тени', 'Soft shadows'],
  's3d.shadowsHint': [
    'Дополнительный марш к источнику света — заметно дороже',
    'An extra march towards the light — noticeably more expensive'
  ],
  's3d.shadowSoft': ['Жёсткость тени', 'Shadow hardness'],
  's3d.shadowSoftHint': [
    'k в оценке min(k·h/t): больше — резче край тени',
    'k in min(k·h/t): larger means a sharper shadow edge'
  ],

  's3d.colorSource': ['Источник цвета', 'Colour source'],
  's3d.color.palette': ['Палитра', 'Palette'],
  's3d.color.custom': ['Два цвета', 'Two colours'],
  's3d.color.paletteHint': [
    'Палитра студии «{name}» ({n} опорных цветов в шейдере), окраска по ловушке орбиты',
    'Studio palette “{name}” ({n} stops in the shader), coloured by orbit trap'
  ],
  's3d.color.resampled': [
    'Палитра содержит {n} опорных цветов — для шейдера она пересэмплирована до 8',
    'The palette has {n} stops — resampled to 8 for the shader'
  ],
  's3d.color.customStops': ['пользовательская', 'custom'],
  's3d.colorA': ['Цвет A (ловушка 0)', 'Colour A (trap 0)'],
  's3d.colorB': ['Цвет B (ловушка 1)', 'Colour B (trap 1)'],
  's3d.colorScale': ['Масштаб ловушки', 'Trap scale'],
  's3d.colorScaleHint': [
    'Значение ловушки орбиты (min |v| или уровень Менгера) умножается на этот коэффициент',
    'The orbit trap value (min |v| or Menger level) is multiplied by this factor'
  ],
  's3d.colorOffset': ['Сдвиг палитры', 'Palette offset'],
  's3d.background': ['Фон', 'Background'],
  's3d.glow': ['Свечение', 'Glow'],
  's3d.glowColor': ['Цвет свечения', 'Glow colour'],
  's3d.gpuOnly': [
    'Действует только в WebGL-рендере; CPU-рендер сервера этот параметр не использует',
    'Applies to the WebGL renderer only; the server CPU renderer ignores it'
  ],

  's3d.fail.unsupported': [
    'WebGL недоступен в этом браузере или отключён',
    'WebGL is unavailable or disabled in this browser'
  ],
  's3d.fail.compile': ['Не удалось скомпилировать шейдер ray marching', 'The ray-marching shader failed to compile'],
  's3d.fail.link': ['Не удалось связать шейдерную программу', 'The shader program failed to link'],
  's3d.fail.lost': [
    'WebGL-контекст потерян (сброс драйвера или нехватка ресурсов GPU)',
    'The WebGL context was lost (driver reset or GPU resources exhausted)'
  ],
  's3d.fail.fallback': [
    'Показан тот же объект, рассчитанный CPU-трассировщиком на сервере (медленнее, без теней и бликов).',
    'Showing the same object computed by the server CPU sphere tracer (slower, no shadows or specular).'
  ],
  's3d.fail.log': ['Журнал ошибки', 'Error log'],
  's3d.fail.hide': ['Скрыть сообщение', 'Hide the notice'],

  's3d.cpu.rendering': ['CPU-рендер {w}×{h}…', 'CPU render {w}×{h}…'],
  's3d.cpu.error': ['Ошибка CPU-рендера', 'CPU render error'],
  's3d.cpu.resolution': ['Разрешение CPU-рендера', 'CPU render resolution'],
  's3d.cpu.width': ['ширина', 'width'],

  's3d.ref.button': ['Эталонный CPU-рендер', 'Reference CPU render'],
  's3d.ref.hint': [
    'Рассчитать тот же вид на сервере (NumPy) и сравнить с WebGL',
    'Render the same view on the server (NumPy) and compare with WebGL'
  ],
  's3d.ref.title': ['Эталонный CPU-рендер', 'Reference CPU render'],
  's3d.ref.subtitle': [
    'Одни и те же формулы DE и камера — два независимых движка: шейдер GPU и трассировщик на сервере',
    'Same DE formulas and camera — two independent engines: the GPU shader and the server tracer'
  ],
  's3d.ref.gpu': ['WebGL (GPU)', 'WebGL (GPU)'],
  's3d.ref.cpu': ['CPU-трассировщик сервера', 'Server CPU tracer'],
  's3d.ref.noGpu': [
    'WebGL-вид недоступен — показан только CPU-рендер',
    'The WebGL view is unavailable — CPU render only'
  ],
  's3d.ref.width': ['Разрешение', 'Resolution'],
  's3d.ref.rerender': ['Пересчитать', 'Render again'],
  's3d.ref.download': ['Скачать CPU PNG', 'Download CPU PNG'],
  's3d.ref.noFrame': ['Изображение ещё не рассчитано', 'No image computed yet'],
  's3d.ref.pixels': ['Пикселей', 'Pixels'],
  's3d.ref.time': ['Время CPU-рендера (с сетью)', 'CPU render time (incl. network)'],
  's3d.ref.camera': ['Камера: yaw / pitch / расстояние / FOV', 'Camera: yaw / pitch / distance / FOV'],
  's3d.ref.steps': ['Макс. шагов луча', 'Max ray steps'],
  's3d.ref.diff': [
    'Различия по построению: CPU-рендер нормирует ловушку орбиты по максимуму кадра, использует радиус выхода 2, не считает блики, тени и свечение и рисует фиксированный фон. Геометрия, камера, направление света и AO совпадают.',
    'By design the CPU render normalises the orbit trap by the frame maximum, uses bailout 2, has no specular, shadows or glow and a fixed background. Geometry, camera, light direction and AO are the same.'
  ]
};

export default studio3d;
