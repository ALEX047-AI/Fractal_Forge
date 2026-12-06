# Установка FractalForge

Готовые сборки — на странице релиза: https://github.com/ALEX047-AI/Fractal_Forge/releases.
Python, Node.js и Rust устанавливать не нужно: всё необходимое входит в пакет. После установки
приложение работает без интернета.

## Windows 10/11 (x64)
| Файл | Что это |
|---|---|
| `FractalForge-<версия>-windows-x64-setup.exe` | установщик (выбор папки, ярлыки на рабочем столе и в меню «Пуск») |
| `FractalForge-<версия>-windows-x64.msi` | MSI-пакет для установки без вопросов и для администраторов |
| `FractalForge-<версия>-windows-x64-portable.zip` | без установки: распакуйте и запустите `FractalForge.exe` |

Установщики не подписаны цифровой подписью, поэтому при первом запуске Windows SmartScreen покажет
предупреждение: «Подробнее» → «Выполнить в любом случае». Проверить файл можно по `SHA256SUMS.txt`:
```powershell
Get-FileHash .\FractalForge-<версия>-windows-x64-setup.exe -Algorithm SHA256
```
Удаление: «Параметры → Приложения» или «Пуск → FractalForge → удалить». Проекты при удалении сохраняются.

## Linux (x86-64)
| Система | Пакет | Установка |
|---|---|---|
| Ubuntu 22.04/24.04, Debian 12/13, Linux Mint 22, Kali | `fractalforge_<версия>_amd64.deb` | `sudo apt install ./fractalforge_<версия>_amd64.deb` |
| Arch Linux, Manjaro | `fractalforge-<версия>-1-x86_64.pkg.tar.zst` | `sudo pacman -U fractalforge-<версия>-1-x86_64.pkg.tar.zst` |
| Arch Linux из исходного рецепта | `PKGBUILD` + `fractalforge-<версия>-linux-x64.tar.gz` | `makepkg -si` в папке с обоими файлами |
| Fedora | `fractalforge-<версия>-1.x86_64.rpm` | `sudo dnf install ./fractalforge-<версия>-1.x86_64.rpm` |
| Любой дистрибутив | `FractalForge-<версия>-linux-x86_64.AppImage` | `chmod +x FractalForge-*.AppImage && ./FractalForge-*.AppImage` |

Какие дистрибутивы реально проверены — [SUPPORTED_PLATFORMS.md](SUPPORTED_PLATFORMS.md).
AppImage требует FUSE (`sudo apt install libfuse2t64` на Ubuntu 24.04, `libfuse2` на 22.04); без FUSE:
`./FractalForge-*.AppImage --appimage-extract-and-run`.

## Где хранятся данные
| | Windows | Linux |
|---|---|---|
| Проекты, библиотека, эксперименты | `%APPDATA%\FractalForge\data` | `~/.local/share/fractalforge` (`$XDG_DATA_HOME`) |
| Кэш | `%LOCALAPPDATA%\FractalForge\cache` | `~/.cache/fractalforge` (`$XDG_CACHE_HOME`) |
| Журналы | `%LOCALAPPDATA%\FractalForge\logs` | `~/.local/state/fractalforge/logs` (`$XDG_STATE_HOME`) |
| Настройки интерфейса (браузерный профиль) | `%APPDATA%\FractalForge` | `~/.config/FractalForge` |

Данные не хранятся в папке установки и переживают обновление и удаление приложения.

## Веб-версия
Без установки, из исходников: [BUILD_GUIDE.md](BUILD_GUIDE.md). Короткий путь — `START_FRACTALFORGE.cmd`
(Windows) или `./start.sh` (Linux); приложение откроется на http://localhost:8000.
