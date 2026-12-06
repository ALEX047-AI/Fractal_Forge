# Работа с Git

## Ветки
| Ветка | Назначение |
|---|---|
| `main` | проверенное состояние; каждый коммит в `main` проходит CI |
| `develop` | интеграция завершённых функций |
| `feature/<тема>` | новая функция или крупная переработка |
| `fix/<тема>` | исправление ошибки |
| `release/<версия>` | подготовка релиза: только исправления, документация, номер версии |

Слияния — через `--no-ff` (или pull request), чтобы в истории оставались границы функций.
Force push и переписывание опубликованной истории запрещены.

## Сообщения коммитов
[Conventional Commits](https://www.conventionalcommits.org/), на английском:
```
type(scope): concise description in the imperative

Why the change was needed and what it changes, wrapped at 72 columns.
```
Типы: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `build`, `ci`, `chore`, `style`, `revert`.
Области: `core`, `formula`, `render`, `research`, `inverse`, `discovery`, `api`, `server`, `ui`, `studio`,
`desktop`, `windows`, `linux`, `docs` и т. п.

Правила: один коммит — одно законченное изменение; заголовок до 72 символов, без точки и эмодзи;
перед коммитом просмотрите `git diff --staged`; не коммитьте секреты, сборки, `data/`, `node_modules/`, `.venv/`.

## Версии и релизы
[Semantic Versioning](https://semver.org/). Релиз создаётся тегом `vX.Y.Z` (или `vX.Y.Z-rc.N`) на `main`:
workflow `release.yml` собирает установщики, считает `SHA256SUMS.txt` и публикует GitHub Release с
описанием из `docs/release-notes/<тег>.md`. Большие бинарные файлы в Git не хранятся — только как
файлы релиза.

## История
Коммиты до 2026-12-06 перенесены из предыдущего открытого репозитория слиянием без переписывания —
подробности в [DEVELOPMENT_HISTORY.md](../DEVELOPMENT_HISTORY.md).
