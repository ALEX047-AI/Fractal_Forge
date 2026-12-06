"""Messages of the core, formula, render, storage, animation and API modules."""

MESSAGES: dict[str, tuple[str, str]] = {
    # ---------------------------------------------------------------- fractal parameters (core)
    "fractal_unknown": ("Неизвестный тип фрактала: {fractal}", "Unknown fractal type: {fractal}"),
    "param_not_finite": ("Параметр {name} должен быть конечным числом", "Parameter {name} must be a finite number"),
    "max_iter_range": ("Число итераций должно быть от 1 до {max}", "The iteration count must be between 1 and {max}"),
    "span_not_positive": ("Масштаб (span) должен быть положительным", "The view width (span) must be positive"),
    "escape_radius_too_small": ("Радиус выхода должен быть не меньше 2", "The escape radius must be at least 2"),
    "power_range": ("Степень p должна быть в диапазоне {lo}–{hi}", "The power p must be between {lo} and {hi}"),
    "ifs_points_range": (
        "Число точек IFS должно быть от {min} до {max}",
        "The number of IFS points must be between {min} and {max}",
    ),
    "ifs_points_min": (
        "Число точек IFS должно быть не меньше {min}",
        "The number of IFS points must be at least {min}",
    ),
    "hp_pair_required": (
        "Координаты высокой точности задаются парой center_x_hp, center_y_hp",
        "High-precision coordinates must be given as a pair center_x_hp, center_y_hp",
    ),
    "hp_invalid": (
        "Координата высокой точности должна быть десятичным числом (например, -0.74364388703715870475)",
        "A high-precision coordinate must be a decimal number (for example -0.74364388703715870475)",
    ),
    "hp_out_of_range": (
        "Координата высокой точности вне диапазона ±{max:g}",
        "The high-precision coordinate is outside ±{max:g}",
    ),
    "deep_zoom_limit": (
        "Глубина масштабирования ограничена шириной области {min_span:g}",
        "Zoom depth is limited to a view width of {min_span:g}",
    ),
    "deep_zoom_family": (
        "Глубокий зум (perturbation) доступен для Мандельброта и Жюлиа",
        "Deep zoom (perturbation) is available for the Mandelbrot and Julia sets only",
    ),
    "escape_family_unknown": ("Неизвестное escape-time семейство: {family}", "Unknown escape-time family: {family}"),
    "newton_degree_range": (
        "Степень многочлена Ньютона должна быть от {lo} до {hi}",
        "The Newton polynomial degree must be between {lo} and {hi}",
    ),
    "lyapunov_sequence_invalid": (
        "Последовательность Ляпунова должна состоять из букв A и B (1–{max} символа)",
        "The Lyapunov sequence must consist of the letters A and B (1–{max} characters)",
    ),
    "image_size_not_positive": ("Размер изображения должен быть положительным", "The image size must be positive"),
    "span_invalid": (
        "Ширина области (span) должна быть конечным положительным числом",
        "The view width (span) must be a finite positive number",
    ),
    "center_not_finite": ("Центр области должен быть конечным", "The view centre must be finite"),
    "depth_range": (
        "Глубина рекурсии для {fractal}: {lo}–{hi}",
        "Recursion depth for {fractal}: {lo}–{hi}",
    ),
    "rasterize_too_many_segments": (
        "Слишком много сегментов для растеризации — уменьшите глубину или разрешение",
        "Too many segments to rasterise: reduce the depth or the resolution",
    ),
    "shape3d_unknown": ("Неизвестная 3D-форма: {shape}", "Unknown 3D shape: {shape}"),
    # ---------------------------------------------------------------- colouring and palettes
    "color_mode_invalid": (
        "Режим окраски: cyclic, normalized, log или histogram",
        "Colour mode must be cyclic, normalized, log or histogram",
    ),
    "color_density_range": (
        "Плотность цвета должна быть в диапазоне {lo}–{hi}",
        "Colour density must be between {lo} and {hi}",
    ),
    "contrast_range": ("Контраст должен быть в диапазоне {lo}–{hi}", "Contrast must be between {lo} and {hi}"),
    "interior_color_invalid": (
        "Цвет внутренней области должен быть в формате #RRGGBB",
        "The interior colour must have the form #RRGGBB",
    ),
    "field_kind_unknown": ("Неизвестный тип поля: {kind}", "Unknown field kind: {kind}"),
    "stop_pos_range": (
        "Позиция цветовой точки должна быть в диапазоне 0–1",
        "A colour stop position must be between 0 and 1",
    ),
    "stop_color_invalid": (
        "Цвет «{color}» должен быть в формате #RRGGBB",
        "Colour “{color}” must have the form #RRGGBB",
    ),
    "palette_too_few_stops": (
        "Палитра должна содержать не менее двух цветовых точек",
        "A palette needs at least two colour stops",
    ),
    "palette_too_many_stops": (
        "Палитра может содержать не более {max} цветовых точек",
        "A palette may contain at most {max} colour stops",
    ),
    "interpolation_invalid": (
        "Интерполяция палитры: linear, smooth или step",
        "Palette interpolation must be linear, smooth or step",
    ),
    "palette_unknown": ("Неизвестная палитра: {palette}", "Unknown palette: {palette}"),
    # ---------------------------------------------------------------- image output and budget
    "image_too_small": ("Минимальный размер изображения {min}×{min}", "The minimum image size is {min}×{min}"),
    "image_side_too_large": ("Максимальная сторона изображения {max} px", "The maximum image side is {max} px"),
    "supersample_range": (
        "Сглаживание (supersample) должно быть 1–{max}",
        "Supersampling must be between 1 and {max}",
    ),
    "image_too_many_pixels": (
        "Слишком большое изображение: {pixels} пикселей (лимит {limit})",
        "The image is too large: {pixels} pixels (limit {limit})",
    ),
    "work_too_large": (
        "Слишком большой объём вычислений: уменьшите разрешение или число итераций",
        "Too much computation: reduce the resolution or the iteration count",
    ),
    "fern_export_too_large": (
        "Папоротник Барнсли экспортируется до {max}×{max} (гистограмма плотности)",
        "The Barnsley fern is exported up to {max}×{max} (density histogram)",
    ),
    "jpeg_quality_range": ("Качество JPEG должно быть {lo}–{hi}", "JPEG quality must be between {lo} and {hi}"),
    "image_format_invalid": ("Формат изображения: png, jpeg или webp", "Image format must be png, jpeg or webp"),
    "render3d_too_large": (
        "3D-рендер на CPU ограничен {max} пикселями",
        "The CPU 3D renderer is limited to {max} pixels",
    ),
    # ---------------------------------------------------------------- animation
    "keyframes_count": (
        "Анимация должна содержать от 1 до {max} ключевых кадров",
        "An animation must have between 1 and {max} keyframes",
    ),
    "keyframe_time_invalid": (
        "Время ключевого кадра должно быть неотрицательным",
        "A keyframe time must be non-negative",
    ),
    "easing_unknown": ("Неизвестная интерполяция: {easing}", "Unknown easing: {easing}"),
    "keyframes_duplicate_time": (
        "Два ключевых кадра не могут иметь одинаковое время",
        "Two keyframes cannot have the same time",
    ),
    "animation_duration_range": (
        "Длительность анимации: {lo}–{hi} с",
        "Animation duration must be between {lo} and {hi} s",
    ),
    "animation_fps_range": ("Частота кадров: {lo}–{hi}", "Frame rate must be between {lo} and {hi}"),
    "animation_too_many_frames": (
        "Слишком много кадров ({frames}); лимит {max}",
        "Too many frames ({frames}); the limit is {max}",
    ),
    "animation_frame_too_large": (
        "Максимальное разрешение кадра анимации {max_w}×{max_h}",
        "The maximum animation frame size is {max_w}×{max_h}",
    ),
    "ffmpeg_missing": (
        "FFmpeg не найден: экспорт MP4 недоступен, используйте ZIP или GIF",
        "FFmpeg was not found: MP4 export is unavailable, use ZIP or GIF",
    ),
    "ffmpeg_failed": ("FFmpeg завершился с ошибкой: {detail}", "FFmpeg failed: {detail}"),
    "animation_format_invalid": (
        "Формат экспорта анимации: zip, gif или mp4",
        "Animation export format must be zip, gif or mp4",
    ),
    # ---------------------------------------------------------------- formula language
    "formula_too_long": ("Формула длиннее {max} символов", "The formula is longer than {max} characters"),
    "formula_number_too_large": ("Слишком большое число", "The number is too large"),
    "formula_bad_char": ("Недопустимый символ «{char}»", "Invalid character “{char}”"),
    "formula_too_many_tokens": ("Формула содержит слишком много элементов", "The formula has too many elements"),
    "formula_expected": ("Ожидается «{expected}», найдено «{found}»", "Expected “{expected}”, found “{found}”"),
    "formula_expected_at_end": (
        "Ожидается «{expected}», найден конец формулы",
        "Expected “{expected}”, found the end of the formula",
    ),
    "formula_too_complex": (
        "Формула слишком сложная (превышено число операций)",
        "The formula is too complex (too many operations)",
    ),
    "formula_too_deep": ("Слишком глубокая вложенность выражения", "The expression is nested too deeply"),
    "formula_unknown_function": ("Неизвестная функция «{name}»", "Unknown function “{name}”"),
    "formula_arg_count": (
        "Функция «{name}» принимает аргументов: {count}",
        "Function “{name}” takes {count} argument(s)",
    ),
    "formula_paren_expected": ("После «{name}» ожидается «(»", "“(” is expected after “{name}”"),
    "formula_unknown_variable": ("Неизвестная переменная «{name}»", "Unknown variable “{name}”"),
    "formula_unexpected_end": ("Неожиданный конец формулы", "Unexpected end of the formula"),
    "formula_unexpected_token": ("Неожиданный символ «{token}»", "Unexpected symbol “{token}”"),
    "formula_bad_param_name": ("Недопустимое имя параметра «{name}»", "Invalid parameter name “{name}”"),
    "formula_empty": ("Пустая формула", "The formula is empty"),
    "formula_trailing": (
        "Лишний фрагмент «{token}» после конца выражения",
        "Unexpected “{token}” after the end of the expression",
    ),
    "formula_invalid_expression": ("Некорректное выражение", "Invalid expression"),
    "formula_mode_invalid": (
        "Режим формулы должен быть mandelbrot или julia",
        "Formula mode must be mandelbrot or julia",
    ),
    "formula_params_too_many": ("Не более {max} параметров формулы", "At most {max} formula parameters"),
    "formula_param_shape": (
        "Параметр {name}: ожидается [re] или [re, im]",
        "Parameter {name}: expected [re] or [re, im]",
    ),
    "formula_warn_no_z": (
        "Формула не зависит от z — итерации не будут меняться",
        "The formula does not depend on z: the iterations will not change",
    ),
    "formula_warn_linear": (
        "Формула линейна по z: фрактальная граница маловероятна",
        "The formula is linear in z: a fractal boundary is unlikely",
    ),
    # ---------------------------------------------------------------- projects and library
    "project_too_large": ("Проект превышает {max_mb} МБ", "The project exceeds {max_mb} MB"),
    "project_bad_params": ("Некорректные параметры фрактала: {detail}", "Invalid fractal parameters: {detail}"),
    "project_bad_palette": ("Некорректная палитра проекта: {detail}", "Invalid project palette: {detail}"),
    "project_not_object": ("Файл проекта должен содержать JSON-объект", "A project file must contain a JSON object"),
    "project_v1_no_render": ("Проект v1 не содержит раздела render", "The v1 project has no render section"),
    "project_version_unsupported": (
        "Неподдерживаемая версия формата проекта: {version}. Поддерживаются: {supported}",
        "Unsupported project format version: {version}. Supported: {supported}",
    ),
    "project_sections_not_objects": (
        "Разделы fractal и color должны быть объектами",
        "The fractal and color sections must be objects",
    ),
    "project_section_not_list": ("Раздел {section} должен быть списком", "Section {section} must be a list"),
    "project_section_too_large": ("Раздел {section} слишком велик", "Section {section} is too large"),
    "project_section_not_object": ("Раздел {section} должен быть объектом", "Section {section} must be an object"),
    "project_corrupt": (
        "Файл повреждён или не является JSON: {detail}",
        "The file is corrupted or is not JSON: {detail}",
    ),
    "project_file_corrupt": ("Файл повреждён", "The file is corrupted"),
    "project_bad_id": ("Некорректный идентификатор проекта", "Invalid project identifier"),
    "project_default_name": ("Без названия", "Untitled"),
    "project_default_name_base44": ("Импорт Base44", "Base44 import"),
    "project_default_name_mvp": ("Проект MVP", "MVP project"),
    "library_unknown_collection": ("Неизвестная коллекция: {collection}", "Unknown collection: {collection}"),
    "library_item_no_name": (
        "Элемент библиотеки должен иметь непустое поле name",
        "A library item needs a non-empty name",
    ),
    "library_item_too_large": ("Элемент библиотеки слишком большой", "The library item is too large"),
    "library_bad_palette": ("Некорректная палитра: {detail}", "Invalid palette: {detail}"),
    "library_full": ("Коллекция переполнена ({max} элементов)", "The collection is full ({max} items)"),
    "json_object_expected": ("Ожидается JSON-объект", "A JSON object is expected"),
    # ---------------------------------------------------------------- HTTP API and jobs
    "request_invalid": ("Некорректный запрос", "Invalid request"),
    "computation_timeout": ("Вычисление прервано: превышено время", "Computation stopped: time limit exceeded"),
    "computation_cancelled": ("Вычисление прервано: запрос отменён", "Computation stopped: the request was cancelled"),
    "orbit_escape_only": (
        "Орбиты доступны для escape-time семейств",
        "Orbits are available for escape-time families",
    ),
    "gpu_field_escape_only": (
        "Эталонное поле доступно для escape-time семейств",
        "The reference field is available for escape-time families",
    ),
    "image_target_invalid": (
        "Цель измерения изображения: set или boundary",
        "The image measurement target must be set or boundary",
    ),
    "roi_invalid": ("ROI задаётся как x0,y0,x1,y1", "The ROI must be given as x0,y0,x1,y1"),
    "sensitivity_parameter_required": ("Укажите исследуемый параметр", "Specify the parameter to study"),
    "research_validation_note": (
        "Оценки на конечном растре; отклонение от теории уменьшается с ростом разрешения",
        "Estimates on a finite raster; the deviation from theory decreases as the resolution grows",
    ),
    "job_file_not_ready": ("Файл результата ещё не готов", "The result file is not ready yet"),
    "job_stopped_timeout": ("Остановлено по таймауту", "Stopped by the time limit"),
    "job_stopped_user": ("Остановлено пользователем", "Stopped by the user"),
}
