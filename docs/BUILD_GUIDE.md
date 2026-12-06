# Сборка FractalForge

## Состав
| Часть | Каталог | Инструменты |
|---|---|---|
| Вычислительный сервер | `backend/` | Python 3.11–3.13, `requirements.txt` |
| Интерфейс | `frontend/` | Node.js 20+ (проверено 22 и 26), Vite |
| Десктоп-оболочка | `desktop/` | Electron 45, electron-builder 26 |
| Упакованный сервер | `packaging/pyinstaller/` | PyInstaller 6 (one-dir) |

## Веб-версия из исходников
```sh
python -m venv .venv
.venv/bin/pip install -r requirements.txt        # Windows: .venv\Scripts\pip
npm --prefix frontend ci
npm --prefix frontend run build
python -m backend.server --port 8000              # или ./start.sh / START_FRACTALFORGE.cmd
```

## Десктоп-приложение
Сначала собирается интерфейс, затем сервер, затем установщики.
```sh
npm --prefix frontend ci && npm --prefix frontend run build
pip install -r requirements.txt pyinstaller
pyinstaller packaging/pyinstaller/fractalforge-server.spec --noconfirm \
  --distpath build/pyinstaller/dist --workpath build/pyinstaller/work
python packaging/smoke/smoke_server.py "$PWD/build/pyinstaller/dist/fractalforge-server/fractalforge-server"
cd desktop && npm ci
npx electron-builder --win --x64     # на Windows: NSIS, MSI, portable ZIP
npx electron-builder --linux --x64   # на Linux: AppImage, deb, pacman, rpm, tar.gz
```
Результат — в `build/desktop/`. PyInstaller не умеет собирать под другую ОС, поэтому Windows-сборка
выполняется на Windows, Linux-сборка — на Linux. Для Linux используется Ubuntu 22.04 (glibc 2.35):
бинарные файлы, собранные на старой glibc, работают на более новых системах, но не наоборот.

Для pacman и rpm нужны `libarchive-tools`, `zstd` и `rpm` (`sudo apt-get install rpm libarchive-tools zstd`).

## Почему one-dir, а не один исполняемый файл
NumPy, SciPy и llvmlite (Numba) содержат сотни динамических библиотек. One-file сборка распаковывала бы
их во временную папку при каждом запуске: это медленно и часто блокируется антивирусами. Каталог
сервера кладётся внутрь установленного приложения (`resources/server`).

## Проверка сборки
| Что | Команда |
|---|---|
| Упакованный сервер | `python packaging/smoke/smoke_server.py <путь к fractalforge-server>` |
| Установка Windows | `pwsh packaging/windows/test-install.ps1 -Installer <setup.exe или .msi>` |
| Установка Linux | `sh packaging/linux/test-install.sh <deb\|pacman\|makepkg\|rpm\|appimage> <каталог>` (в чистом контейнере) |
| Приложение | `<приложение> --smoke-test` — запускает сервер, проверяет интерфейс и API, печатает JSON и завершается |

## CI
`.github/workflows/`: `ci.yml` (линтеры, тесты, E2E), `build-windows.yml`, `build-linux.yml` (сборка и
проверка установки в контейнерах дистрибутивов), `release.yml` (по тегу `v*`: сборки, `SHA256SUMS.txt`,
GitHub Release). Установщики не подписаны: сертификата подписи кода у проекта нет.

## FFmpeg
FFmpeg в сборку не входит (лицензионные условия и размер). Если `ffmpeg` есть в `PATH`, становится
доступен экспорт анимации в MP4; без него остаются ZIP с кадрами и GIF.
