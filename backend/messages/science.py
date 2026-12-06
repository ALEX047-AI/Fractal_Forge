"""Messages of the inverse design, discovery and research modules.

Codes are prefixed by area: ``inv_`` (Inverse Fractal Design and Formula
Discovery), ``disc_`` (Fractal Discovery), ``res_`` (Research: box-counting,
experiments, batch analysis and saved studies).  ``note_*`` codes are not
errors: they are the explanatory notes returned with inverse / discovery
results (``notes_i18n``, see docs/INVERSE_API_CONTRACT.md).
"""

MESSAGES: dict[str, tuple[str, str]] = {
    # ---------------------------------------------------------------- inverse: masks and images
    "inv_image_too_large": ("Файл изображения слишком большой", "The image file is too large"),
    "inv_image_too_many_pixels": ("Изображение содержит слишком много пикселей", "The image has too many pixels"),
    "inv_image_unreadable": ("Не удалось прочитать изображение", "The image could not be read"),
    "inv_mask_not_string": ("Маска должна быть строкой data URL", "The mask must be a data URL string"),
    "inv_mask_bad_base64": ("Маска не является корректным base64", "The mask is not valid base64"),
    "inv_mask_too_large": ("Максимальный размер маски {max}×{max}", "The maximum mask size is {max}×{max}"),
    "inv_mask_too_small": ("Минимальный размер маски 8×8", "The minimum mask size is 8×8"),
    "inv_mask_size": ("Размер маски должен быть от 8 до {max}", "The mask size must be between 8 and {max}"),
    "inv_mask_family": (
        "Маска поддерживается только для семейств с ограниченными орбитами и геометрических множеств",
        "Masks are supported only for bounded-orbit families and geometric sets",
    ),
    "inv_mask_mode": ("Режим бинаризации: otsu или threshold", "Binarisation mode: otsu or threshold"),
    "inv_mask_threshold": ("Порог должен быть от 0 до 1", "The threshold must be between 0 and 1"),
    "inv_target_not_square": ("Целевая маска должна быть квадратной", "The target mask must be square"),
    # ---------------------------------------------------------------- inverse: search settings
    "inv_unknown_family": (
        "Неизвестное семейство обратного поиска: {family}",
        "Unknown inverse-search family: {family}",
    ),
    "inv_method": ("Метод поиска: {methods}", "Search method: {methods}"),
    "inv_no_family": ("Выберите хотя бы одно семейство", "Select at least one family"),
    "inv_resolution": (
        "Разрешение поиска должно быть от 32 до 256",
        "The search resolution must be between 32 and 256",
    ),
    "inv_budget": (
        "Бюджет должен быть от 10 до 20000 вычислений",
        "The budget must be between 10 and 20000 evaluations",
    ),
    "inv_top_k": ("top_k должно быть от 1 до 20", "top_k must be between 1 and 20"),
    "inv_local_radius": ("Радиус локального поиска должен быть в (0, 2]", "The local search radius must be in (0, 2]"),
    "inv_weights_sum": ("Сумма весов должна быть положительной", "The sum of the weights must be positive"),
    "inv_align": ("align: none или similarity", "align: none or similarity"),
    "inv_ranking": ("Недопустимые параметры ранжирования", "Invalid ranking parameters"),
    "inv_base_params": ("Недопустимые базовые параметры: {names}", "Invalid base parameters: {names}"),
    "inv_max_iter": (
        "Для обратного поиска число итераций не больше 5000",
        "Inverse search allows at most 5000 iterations",
    ),
    # ---------------------------------------------------------------- inverse: saved experiments
    "inv_exp_name": ("Укажите название эксперимента", "Enter an experiment name"),
    "inv_exp_no_target": ("Эксперимент должен содержать целевую маску", "The experiment must contain a target mask"),
    "inv_exp_too_large": ("Эксперимент слишком большой для сохранения", "The experiment is too large to save"),
    "inv_exp_not_found": ("Эксперимент не найден", "Experiment not found"),
    # ---------------------------------------------------------------- inverse / formula discovery: result notes
    "note_unreachable": (
        "Цель недостижима в выбранных семействах: лучший IoU {iou:.3f} < {limit}. "
        "Показаны ближайшие найденные решения.",
        "The target is not reachable within the selected families: best IoU {iou:.3f} < {limit}. "
        "The closest solutions found are shown.",
    ),
    "note_roi_not_reproduced": (
        "Изменённую область не удалось воспроизвести точно (ошибка в области {error:.1%}). "
        "Семейство не позволяет менять только эту часть множества — попробуйте другие семейства.",
        "The edited region could not be reproduced exactly (error in the region {error:.1%}). "
        "The family cannot change only this part of the set — try other families.",
    ),
    "note_protected_changed": (
        "Защищённые области изменились ({error:.1%} пикселей).",
        "Protected regions changed ({error:.1%} of pixels).",
    ),
    "note_beats_baseline": (
        "Метод превзошёл базовый случайный поиск: {loss:.4f} против {baseline:.4f}.",
        "The method beat the random-search baseline: {loss:.4f} vs {baseline:.4f}.",
    ),
    "note_not_beats_baseline": (
        "Метод не превзошёл базовый случайный поиск: {loss:.4f} против {baseline:.4f}.",
        "The method did not beat the random-search baseline: {loss:.4f} vs {baseline:.4f}.",
    ),
    "note_ambiguous": (
        "Несколько наборов параметров дают практически одинаковую структуру (кандидаты {ranks}); "
        "по одной маске их различить нельзя.",
        "Several parameter sets give practically the same structure (candidates {ranks}); "
        "a single mask cannot tell them apart.",
    ),
    "note_mirror_pair": (
        "Зеркальная пара c и c̄: множества Жюлиа симметричны относительно вещественной оси.",
        "Mirror pair c and c̄: Julia sets are symmetric about the real axis.",
    ),
    "note_templates_equivalent": (
        "Несколько шаблонов объясняют цель одинаково хорошо (в пределах допуска): {formulas}. "
        "Выбор между ними по одной маске невозможен.",
        "Several templates explain the target equally well (within the tolerance): {formulas}. "
        "A single mask cannot choose between them.",
    ),
    "note_no_template": (
        "Ни один шаблон библиотеки не воспроизводит цель (лучший IoU {iou:.3f}).",
        "No template of the library reproduces the target (best IoU {iou:.3f}).",
    ),
    "note_descriptive": (
        "Сходство — описательная метрика, а не вероятность того, что формула «истинная».",
        "Similarity is a descriptive metric, not the probability that the formula is the “true” one.",
    ),
    # ---------------------------------------------------------------- fractal discovery
    "disc_empty_space": ("Пространство поиска пусто", "The search space is empty"),
    "disc_unknown_param": ("Неизвестный параметр поиска: {name}", "Unknown search parameter: {name}"),
    "disc_bad_range": ("Некорректный диапазон для {name}", "Invalid range for {name}"),
    "disc_log_positive": (
        "Логарифмическая шкала {name} требует положительных границ",
        "The log scale of {name} requires positive bounds",
    ),
    "disc_strategy": ("Стратегия поиска: random или evolution", "Search strategy: random or evolution"),
    "disc_budget": ("Бюджет поиска: 4–3000 оценок", "Search budget: 4–3000 evaluations"),
    "disc_size": ("Размер оценочного изображения: 48–320", "Evaluation image size: 48–320"),
    "disc_disclaimer": (
        "Кандидаты отобраны по численным критериям и требуют дальнейшего исследования; "
        "это не доказательство открытия новых математических объектов.",
        "Candidates are selected by numerical criteria and need further study; "
        "this is not proof of the discovery of new mathematical objects.",
    ),
    # ---------------------------------------------------------------- research: box-counting and experiments
    "res_mask_shape": (
        "Требуется двумерная маска размером не менее 8×8",
        "A two-dimensional mask of at least 8×8 is required",
    ),
    "res_mask_empty": (
        "Маска пуста: измеряемое множество не содержит ни одного пикселя",
        "The mask is empty: the measured set has no pixels",
    ),
    "res_mask_full": (
        "Маска заполнена полностью: выберите другую область или цель измерения",
        "The mask is completely filled: choose another region or measurement target",
    ),
    "res_mask_mixed": (
        "Маска должна содержать и заполненные, и пустые пиксели",
        "The mask must contain both filled and empty pixels",
    ),
    "res_offsets": ("Число смещений сетки: 1–8", "Number of grid offsets: 1–8"),
    "res_few_scales": (
        "Для регрессии нужно не менее трёх масштабов в выбранном диапазоне",
        "The regression needs at least three scales in the selected range",
    ),
    "res_target": ("Цель измерения: set, boundary или exterior", "Measurement target: set, boundary or exterior"),
    "res_resolutions": (
        "Разрешения: от 1 до 12 значений в диапазоне 64–4096",
        "Resolutions: 1 to 12 values in the range 64–4096",
    ),
    "res_sensitivity_param": (
        "Параметр {name} не поддерживает анализ чувствительности",
        "Parameter {name} does not support sensitivity analysis",
    ),
    "res_sensitivity_values": ("Задайте от 2 до 40 значений параметра", "Give 2 to 40 parameter values"),
    "res_compare_count": ("Сравнивать можно от 1 до 8 структур", "From 1 to 8 structures can be compared"),
    "res_image_invalid": (
        "Файл не является корректным изображением PNG/JPEG",
        "The file is not a valid PNG/JPEG image",
    ),
    "res_image_format": ("Поддерживаются только PNG и JPEG", "Only PNG and JPEG are supported"),
    "res_image_too_large": ("Изображение слишком большое", "The image is too large"),
    "res_roi_outside": (
        "Область интереса выходит за пределы изображения",
        "The region of interest lies outside the image",
    ),
    "res_threshold": ("Порог бинаризации должен быть 0–1", "The binarisation threshold must be 0–1"),
    "res_unknown_reference": ("Неизвестная эталонная структура: {name}", "Unknown reference structure: {name}"),
    "res_validation_resolution": ("Разрешение проверки: 128–4096", "Validation resolution: 128–4096"),
    "res_line_width": ("Толщина линии должна быть ≥ 1", "The line width must be ≥ 1"),
    "res_jpeg_quality": ("Качество JPEG: 1–100", "JPEG quality: 1–100"),
    "res_noise_fraction": ("Доля шума должна быть 0–1", "The noise fraction must be 0–1"),
    # ---------------------------------------------------------------- research: batch analysis
    "res_batch_mode": ("Режим бинаризации: otsu или fixed", "Binarisation mode: otsu or fixed"),
    "res_batch_threshold": (
        "Фиксированный порог бинаризации должен быть в интервале (0, 1)",
        "The fixed binarisation threshold must be in (0, 1)",
    ),
    "res_batch_target": ("Цель измерения изображения: set или boundary", "Image measurement target: set or boundary"),
    "res_fit_bounds": ("Границы диапазона регрессии: 1–8192 px", "Regression range bounds: 1–8192 px"),
    "res_fit_order": (
        "Нижняя граница диапазона регрессии должна быть меньше верхней",
        "The lower bound of the regression range must be below the upper bound",
    ),
    "res_image_empty_file": ("Пустой файл", "Empty file"),
    "res_image_file_too_large": ("Файл превышает {mb} МБ", "The file exceeds {mb} MB"),
    "res_image_bomb": (
        "Изображение слишком большое (защита от «бомбы декомпрессии»)",
        "The image is too large (decompression-bomb protection)",
    ),
    "res_image_unreadable": (
        "Файл не является изображением, которое может прочитать Pillow",
        "The file is not an image Pillow can read",
    ),
    "res_image_unsupported": (
        "Формат {format} не поддерживается; допустимы: {allowed}",
        "Format {format} is not supported; allowed: {allowed}",
    ),
    "res_image_pixels": (
        "Изображение {width}×{height} превышает лимит {limit} пикселей (защита от «бомбы декомпрессии»)",
        "The image {width}×{height} exceeds the limit of {limit} pixels (decompression-bomb protection)",
    ),
    "res_image_too_small": ("Изображение меньше {side}×{side} px", "The image is smaller than {side}×{side} px"),
    "res_image_multiframe": ("Многокадровые изображения не поддерживаются", "Multi-frame images are not supported"),
    "res_image_truncated": ("Изображение повреждено или обрезано", "The image is damaged or truncated"),
    "res_binary_empty": (
        "После бинаризации маска пуста: измените порог или инверсию",
        "The mask is empty after binarisation: change the threshold or the inversion",
    ),
    "res_binary_full": (
        "После бинаризации маска заполнена полностью: измените порог или инверсию",
        "The mask is completely filled after binarisation: change the threshold or the inversion",
    ),
    "res_batch_count": (
        "Пакет должен содержать от 1 до {max} изображений",
        "A batch must contain 1 to {max} images",
    ),
    "res_batch_no_files": ("Не переданы изображения", "No images were sent"),
    "res_batch_file_too_large": (
        "Файл №{index} ({label}) превышает {mb} МБ",
        "File #{index} ({label}) exceeds {mb} MB",
    ),
    "res_batch_total_too_large": ("Суммарный размер пакета слишком велик", "The total size of the batch is too large"),
    "res_batch_file_rejected": ("Файл №{index} ({label}): {reason}", "File #{index} ({label}): {reason}"),
    "res_batch_job_not_found": ("Задача не найдена", "Job not found"),
    "res_batch_wrong_job": ("Задача не является пакетным анализом", "The job is not a batch analysis"),
    "res_batch_not_finished": ("Пакетный анализ ещё не завершён", "The batch analysis has not finished yet"),
    # ---------------------------------------------------------------- research: saved studies
    "res_study_not_found": ("Исследование или файл не найдены", "Study or file not found"),
    "res_batch_id": ("Некорректный идентификатор пакета", "Invalid batch identifier"),
    "res_study_id": ("Некорректный идентификатор исследования", "Invalid study identifier"),
    "res_study_corrupt": ("Файл исследования повреждён", "The study file is damaged"),
    "res_study_no_rows": (
        "В пакете нет успешно обработанных изображений",
        "The batch has no successfully processed images",
    ),
    "res_study_limit": ("Достигнут лимит в {max} исследований", "The limit of {max} studies has been reached"),
    "res_study_bad_file": ("Некорректное имя файла в пакете", "Invalid file name in the batch"),
    "res_study_schema": ("Неподдерживаемый формат исследования: {schema}", "Unsupported study format: {schema}"),
    "res_study_file_kind": ("Тип файла: source или mask", "File type: source or mask"),
    "res_study_compare_count": (
        "Для сравнения выберите от 2 до 8 разных исследований",
        "Select 2 to 8 different studies to compare",
    ),
}
