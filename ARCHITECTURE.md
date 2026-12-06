# FractalForge — архитектура

Модульный монолит: один Python-процесс (FastAPI) с независимым математическим ядром и одно SPA-приложение (React).
Один и тот же интерфейс и сервер работают в двух редакциях:

- **веб-версия** — сервер запускается из исходников (`START_FRACTALFORGE.cmd`, `./start.sh`), интерфейс открывается в браузере;
- **десктоп-приложение** — оболочка Electron запускает упакованный сервер и показывает тот же интерфейс в своём окне.

```text
Десктоп (Electron, desktop/)                 Веб (scripts/ffctl.py)
 ├─ один экземпляр, журналы, перезапуск       └─ uvicorn на :8000
 └─ запускает resources/server/fractalforge-server
      --port 0 --parent-pid <pid>, FF_API_TOKEN=<случайный>
      ← {"event":"ready","port":N}  → окно открывает http://127.0.0.1:N/?ff_token=…
```

```text
Браузер (React 19 + TypeScript + Tailwind, дизайн Base44)
 ├─ Studio · Inverse Design · Formula Lab · Research · Discovery · Animation · Palette · Gallery · Learning · Settings
 ├─ GPU 2D: WebGL escape-time (float32), сверка с сервером ─┐ резервный режим
 ├─ 3D Studio: WebGL ray marching (GPU браузера)  ──┐ резервный режим
 └─ api/client.ts ── HTTP/JSON, PNG ──────────────┐ │
                                                  ▼ ▼
FastAPI (backend/api) ── security.py (Host, Origin, токен), валидация Pydantic, отмена, коды ошибок RU/EN
 ├─ render/      Rendering & Palette Engine: окраска, LUT, кэш полей, тайловый экспорт, PNG-метаданные
 ├─ core/        Fractal Computation Engine: viewport, escape-time, Newton, Lyapunov, геометрия, IFS,
 │               Mandelbulb/Menger (CPU), Numba JIT + NumPy-эталон, perturbation (perturb.py), отмена
 ├─ formula/     Formula Engine: токенизатор → AST → интерпретатор NumPy / JIT-компилятор (Numba) из AST
 ├─ inverse/     Inverse Fractal Design: маски, метрики, целевая функция, поиск (multilevel / DE / random),
 │               Formula Discovery, эталонные эксперименты, хранение экспериментов
 ├─ research/    Research Engine: box-counting, регрессия, эталоны, эксперименты, изображения, пакетный анализ,
 │               сохранённые исследования, аудит метода (studies.py)
 ├─ discovery/   Discovery Engine: метрики и воспроизводимый поиск (random / evolution)
 ├─ animation/   Animation Engine: ключевые кадры, интерполяция, ZIP/GIF/MP4 (FFmpeg, если есть)
 ├─ storage/     Project Storage: fractalforge.project.v2, миграции v1/Base44, библиотека, автосохранение
 └─ jobs.py      фоновые задачи: очередь, прогресс, отмена, таймауты
```

## Принципы
1. **Ядро не зависит от UI и HTTP.** `backend.core`, `backend.formula`, `backend.research`, `backend.discovery` не импортируют FastAPI и используются тестами напрямую.
2. **Математика отделена от окраски.** `compute_field()` → `Field` (значения, маска, доп. данные); `colorize()` превращает поле в пиксели. Кэш полей по хэшу математических параметров даёт мгновенную перекраску.
3. **Один источник параметров.** Реестр `core/registry.py` описывает семейства, диапазоны, значения по умолчанию, виды и теоретические размерности; фронтенд получает его через `GET /api/catalog`.
4. **Отзывчивость.** Прогрессивная отрисовка (¼ разрешения → полное), отмена устаревших запросов (`AbortController` в браузере → разрыв соединения → `CancelToken.cancel()` на сервере), CSS-трансформация предыдущего кадра при панорамировании.
5. **Ограничение ресурсов.** `config.py`: пиксели интерактивного рендера (4 Мп), экспорта (67 Мп, по полосам), итерации (20 000), объём работы, размер загрузок, длительность задач, число одновременных задач, размер кэша. Всё переопределяется переменными окружения `FF_*`.
6. **Честность результатов.** Оценки сопровождаются интервалами, предупреждениями и конфигурацией; Discovery выдаёт кандидатов, а не «открытия».

## Десктоп-оболочка
| Требование | Реализация |
|---|---|
| Запуск сервера без терминала | `desktop/src/server.js`: `spawn` со скрытым окном, чтение строки готовности из stdout |
| Свободный порт | сервер сам привязывает сокет к порту 0 и сообщает номер (`backend/server.py`) — нет гонки «нашли порт → закрыли → открыли» |
| Ожидание готовности | строка `{"event":"ready"}` после старта приложения; таймаут 180 с |
| Защита API | `backend/security.py`: только loopback-`Host`, только своё `Origin`, сессионный токен (заголовок `X-FF-Token` или cookie `HttpOnly; SameSite=Strict`) |
| Завершение | при выходе — дерево процессов (`taskkill /T` на Windows, SIGTERM → SIGKILL на Linux); сервер сам завершается, если родитель исчез |
| Аварии | неожиданный выход сервера → диалог «Перезапустить / Выйти» с путём к журналам |
| Один экземпляр | `requestSingleInstanceLock`; повторный запуск фокусирует окно |
| Данные | `FF_USER_DIRS=1` → `%APPDATA%` / XDG (`backend/config.py`), не папка установки |
| Проверка | `--smoke-test`: запуск сервера, интерфейс, запрос к API со страницы, JSON в stdout |

### Почему Electron, а не Tauri 2
Рассматривались Tauri 2, Electron и PyWebView.
- **WebGL2 на Linux.** Tauri и PyWebView используют системный WebView: WebKitGTK на Linux и WebView2 на
  Windows. GPU-режим Studio и 3D Studio требуют WebGL2, а поддержка WebGL в WebKitGTK зависит от его версии
  (в Ubuntu 22.04, Debian 12 и Arch она разная) и от драйвера. Electron везёт собственный Chromium — тот же
  движок, на котором проверены GPU-рендеринг и сверка GPU↔CPU.
- **Сборка.** Для Tauri нужны Rust и MSVC Build Tools. electron-builder одним инструментом собирает NSIS,
  MSI, ZIP, AppImage, deb, pacman, rpm и tar.gz.
- **Цена — размер.** Chromium добавляет около 100 МБ к установщику; сервер с NumPy, SciPy и Numba занимает
  около 260 МБ при любой оболочке.
- **Независимость от оболочки.** Оболочка не содержит прикладной логики: интерфейс — обычная страница
  сервера, поэтому веб-версия остаётся полноценной, а замена оболочки не затрагивает приложение.

### Упаковка сервера
PyInstaller, one-dir: NumPy, SciPy, llvmlite, Pillow и собранный интерфейс (`frontend/dist`) лежат рядом с
`fractalforge-server` в `resources/server`. Numba компилирует ядра при запуске (кэш на диск не пишется),
поэтому первая отрисовка медленнее. FFmpeg не входит в поставку; MP4 доступен, если `ffmpeg` есть в системе.
Список маршрутов подключается явно (`backend/api/__init__.py`): автоматический поиск модулей через
`pkgutil` в архиве PyInstaller ничего не находит.

## Поток данных Studio
1. Изменение параметра → store (история undo/redo) → `FractalCanvas`.
2. Через 35 мс: запрос превью (¼), затем полного кадра; предыдущий запрос прерывается.
3. Сервер: валидация → бюджет → кэш поля или `compute_field` (Numba, полосы по ~64 тыс. пикселей с проверкой отмены) → окраска → PNG + заголовок `X-FF-Stats`.
4. Клиент принимает только ответ последнего запроса (номер последовательности).

## Фоновые задачи
`POST …/jobs` создаёт `Job` (queued → running → completed/failed/cancelled). Прогресс обновляется через `CancelToken.progress`; результат — JSON или файл (`/api/jobs/{id}/file`). Используются для исследований, Discovery, экспорта изображений и анимаций.

## Inverse Fractal Design
`POST /api/inverse/jobs` → `run_inverse` (`backend/inverse/search.py`): цель (маска PNG) декодируется и
приводится к разрешениям поиска; `Problem` (`objective.py`) вычисляет кандидата через тот же
`compute_field`, что и Studio, и сравнивает с целью (взвешенные Dice/IoU + штраф сложности). Методы
используют общий счётчик бюджета, проверку отмены и прогресс задачи. Результат — JSON с кандидатами
(параметры для `/api/render`, метрики, маска и карта различий в PNG data URL). Подробно —
`docs/INVERSE_FRACTAL_DESIGN.md`, контракт — `docs/INVERSE_API_CONTRACT.md`.

## Подключение API
`backend/api/routes.py` — основные маршруты; любой модуль `backend/api/routes_<имя>.py` с объектом
`router` подключается автоматически (`backend/api/__init__.py`): `routes_inverse`, `routes_gpu`,
`routes_research_batch`.

## Хранение
`config.data_dir()` — в исходниках `./data`, в упакованном приложении `%APPDATA%\FractalForge\data` или `$XDG_DATA_HOME/fractalforge` (переменная `FRACTALFORGE_DATA` переопределяет всё): `projects/*.json`, `inverse/<id>.json` (эксперименты обратного поиска), `research/studies/<id>/` (исследования с исходными изображениями и масками), `library/{palettes,formulas,favorites,...}.json`, `autosave.json`, `jobs/<id>/`. Запись атомарная (временный файл + `os.replace`), идентификаторы проверяются регулярным выражением (защита от обхода путей). Браузер дополнительно хранит рабочее состояние в `localStorage` (`fractalforge.v2`).

## Отличия от предварительного описания
| Описание задания / прежних ТЗ | Фактически |
|---|---|
| React + TS + FastAPI + NumPy + Pytest | сохранено; добавлены SciPy (t-квантили), Numba (опц. JIT), Tailwind, Vitest |
| Formula Lab = обратный подбор параметров (ТЗ 2026-10) | Formula Lab — редактор формул; подбор параметров по целевой маске — отдельное пространство «Обратное проектирование» |
| ГПУ-ускорение | 3D в браузере (WebGL); 2D escape-time в студии — WebGL float32 по настройке «Авто / CPU / GPU» с автоматическим откатом на сервер (`frontend/src/components/gpu2d`); экспорт и исследования — CPU (Numba) |
| Глубокий зум | Мандельброт/Жюлиа: perturbation с одной опорной орбитой и ребейзингом (`core/perturb.py`), центр — десятичные строки; см. `docs/BENCHMARKS_RENDER.md` |
| `shared/schemas` JSON Schema | контракты — Pydantic-схемы (`/openapi.json`) и зеркальные TS-типы `frontend/src/api/types.ts` |
