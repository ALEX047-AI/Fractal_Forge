"""Messages shared by the HTTP layer, jobs and the desktop launcher."""

MESSAGES: dict[str, tuple[str, str]] = {
    "invalid_value": ("Некорректное значение: {detail}", "Invalid value: {detail}"),
    "not_found": ("Объект не найден", "Not found"),
    "api_not_found": ("Неизвестный маршрут API", "Unknown API route"),
    "forbidden": (
        "Доступ запрещён: запрос не от FractalForge",
        "Forbidden: the request did not come from FractalForge",
    ),
    "upload_too_large": ("Файл превышает допустимый размер", "The file exceeds the size limit"),
    "job_not_found": ("Задача не найдена", "Job not found"),
    "job_no_file": ("У задачи нет файла результата", "The job has no result file"),
}
