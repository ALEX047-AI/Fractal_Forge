# Руководство разработчика

## Окружение
- Python 3.11–3.13 (проверено на 3.12.10), Node.js ≥ 20 (проверено на 26.13), npm.
- Необязательно: FFmpeg в `PATH` (экспорт MP4). Numba ставится из `requirements.txt`; при недоступности ядро работает на NumPy.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
cd frontend; npm install; cd ..
```

## Запуск одной командой
`START_FRACTALFORGE.cmd` / `./start.sh` вызывают `scripts/ffctl.py start` (только стандартная библиотека):
создаёт `.venv`, ставит зависимости при изменении `requirements.txt`, собирает `frontend/dist`, если его нет,
запускает uvicorn в фоне (PID в `data/server.json`, журнал в `logs/server.log`), ждёт `/api/health` и
открывает браузер. Параметры: `--port`, `--no-browser`, `--rebuild`. `ffctl.py stop|status|test [--quick]`.

## Запуск в режиме разработки
```powershell
.\.venv\Scripts\python -m uvicorn backend.main:app --port 8000
```
```powershell
npm --prefix frontend run dev
```
Откройте http://localhost:5173 (Vite проксирует `/api` на порт 8000; другой порт API — переменная `FF_API_PORT`, порт Vite — `FF_UI_PORT`). Первый запуск компилирует JIT-ядра (≈ 20–30 с, фоновый прогрев при старте сервера).

## Production
```powershell
npm --prefix frontend run build
.\.venv\Scripts\python -m uvicorn backend.main:app --port 8000
```
Если существует `frontend/dist`, сервер отдаёт SPA на http://localhost:8000.

## Структура
```
backend/
  core/        viewport.py escape.py jit.py newton.py lyapunov.py geometric.py mandelbulb.py
               registry.py compute.py field.py cancel.py perturb.py (глубокое масштабирование)
  formula/     parser.py interpreter.py evaluator.py compiler.py (JIT из AST) bench.py __init__.py (примеры)
  inverse/     masks.py metrics.py families.py objective.py search.py discovery.py benchmark.py store.py
  render/      palettes.py colorize.py pipeline.py
  research/    boxcount.py experiments.py references.py batch.py store.py studies.py
  discovery/   metrics.py search.py
  animation/   timeline.py
  storage/     projects.py
  api/         schemas.py routes.py routes_inverse.py routes_gpu.py routes_research_batch.py
  messages/    каталог кодов ошибок RU/EN (common, core, science)
  errors.py security.py server.py (точка входа для десктопа: свободный порт, строка готовности, сторож)
  jobs.py config.py main.py engine.py (совместимость с MVP)
frontend/src/
  api/         client.ts types.ts           — контракт с backend
  lib/         store.tsx view.ts defaults.ts palettes.ts navigation.ts i18n/
  components/  ui.tsx FractalCanvas.tsx Thumb.tsx ExportDialog.tsx ProjectDialogs.tsx shell/ + папки по разделам
  pages/       по одной странице на рабочее пространство
tests/         pytest (ядро, deep zoom, формулы и JIT, обратный поиск, исследования, пакетный анализ, discovery,
               хранение, рендер, GPU API, API)
scripts/       ffctl.py (запуск), measure_performance.py, run_discovery_study.py
desktop/       Electron-оболочка (src/main.js, server.js), electron-builder.yml, тесты жизненного цикла
packaging/     PyInstaller (pyinstaller/), smoke-тест сервера, тесты установки Windows/Linux, PKGBUILD, иконки
```

## Как добавить семейство фракталов
1. Реализуйте вычисление поля в `backend/core` (функция от комплексной сетки + `CancelToken`).
2. Добавьте ветку в `compute.compute_field` и запись в `registry.FRACTALS` (параметры, диапазоны, вид по умолчанию, размерность при наличии).
3. Добавьте идентификатор в `api/schemas.FractalId` и `frontend/src/api/types.ts`.
4. Тесты: известные точки/свойства + `test_render_every_family` подхватит семейство автоматически.

## Локализация
Строки UI — пары `[ru, en]` в `frontend/src/lib/i18n/ns/*.ts`; файлы подключаются автоматически (`import.meta.glob`). Тест `core.test.ts` проверяет, что у каждого ключа есть оба перевода.

## Формат проекта `fractalforge.project.v2`
```json
{
  "schema_version": "fractalforge.project.v2", "app_version": "1.0.0", "engine_version": "ffengine-1.0.0",
  "id": "p-…", "name": "…", "created": 0, "modified": 0,
  "fractal": { "fractal": "mandelbrot", "center_x": -0.6, "center_y": 0, "span": 3.4, "max_iter": 250, "…": "…" },
  "color": { "palette": "cosmic", "stops": null, "interpolation": "linear", "color_mode": "cyclic", "…": "…" },
  "bookmarks": [], "formulas": [], "palettes": [], "experiments": [], "discoveries": [],
  "animation": { "keyframes": [], "duration": 6, "fps": 24 }, "studio3d": {}, "notes": ""
}
```
Миграции: `fractalforge.project.v1` (MVP) и экспорт прототипа Base44 (`{view, paletteId}`) преобразуются при загрузке; неизвестная версия → понятная ошибка 422.

## API
Полная схема: http://localhost:8000/docs (OpenAPI). Основные маршруты: `/api/health`, `/api/catalog`, `/api/render`, `/api/orbit`, `/api/formula/validate`, `/api/render3d`, `/api/research/{measure,image,validation,csv,jobs}`, `/api/discovery/jobs`, `/api/animation/{frame,state,jobs}`, `/api/export/image`, `/api/jobs/{id}[/cancel|/file]`, `/api/projects[...]`, `/api/autosave`, `/api/library/{collection}`, `/api/inverse/...` (`docs/INVERSE_API_CONTRACT.md`), `/api/gpu/{info,lut,field}`, `/api/research/batch`, `/api/research/studies[...]`. Совместимость с MVP: поля `model`, `c_real`, `c_imag`, маршрут `/api/research/box-counting`.

## Научные прогоны
```
python -m backend.inverse.benchmark --method multilevel --out docs/data/inverse_benchmark_multilevel.json
python scripts/run_discovery_study.py
python -m backend.research.studies --out docs/data/research_study.json
python -m backend.formula.bench
python scripts/measure_performance.py --port 8000 --pid <PID сервера>
```

## Ошибки и локализация
Ошибку, которую увидит пользователь, поднимайте как `FFError("<код>", **параметры)` и добавьте код с парой
текстов RU/EN в `backend/messages/<область>.py`. Тест `tests/test_errors.py` проверяет, что каждый
использованный код есть в каталоге и плейсхолдеры совпадают.

## Как добавить шаблон в обратный поиск
Добавьте запись в `backend/inverse/families.py` (`fixed` — постоянные параметры, `params` — свободные с
границами, `complexity`); для шаблонов на формулах параметр `a` передаётся через `a_re`/`a_im`.
Добавьте тест восстановления в `tests/test_inverse.py`.

## Переменные окружения
`FF_API_TOKEN` (сессионный токен API), `FF_USER_DIRS=1` (каталоги платформы вместо `./data`), `FF_ALLOWED_HOSTS` (дополнительные имена хоста), `FF_PORT` (порт для ffctl), `FRACTALFORGE_DATA`, `FF_DISABLE_JIT`, `FF_MAX_RENDER_PIXELS`, `FF_MAX_EXPORT_PIXELS`, `FF_MAX_SIDE`, `FF_MAX_ITER`, `FF_MAX_WORK`, `FF_REQUEST_TIMEOUT`, `FF_MAX_JOBS`, `FF_MAX_UPLOAD`, `FF_MAX_UPLOAD_PIXELS`, `FF_MAX_3D_PIXELS`, `FF_MAX_FRAMES`, `FF_CACHE_BYTES`.
