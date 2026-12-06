# Участие в разработке

Спасибо за интерес к FractalForge. Проект развивается в рамках Sukharev Engineering Lab.

1. Окружение и сборка — [docs/BUILD_GUIDE.md](docs/BUILD_GUIDE.md), архитектура — [ARCHITECTURE.md](ARCHITECTURE.md).
2. Стандарт кода — [docs/CODING_STANDARD.md](docs/CODING_STANDARD.md), ветки и сообщения коммитов —
   [docs/GIT_WORKFLOW.md](docs/GIT_WORKFLOW.md).
3. Перед pull request запустите проверки: `RUN_TESTS.cmd` / `./test.sh`, `ruff check backend tests`,
   `npm --prefix frontend run lint`.
4. Опишите в pull request, что изменилось и как это проверено. Для научных изменений приложите
   результаты экспериментов (`docs/data/`) и не меняйте критерии успеха существующих экспериментов.
5. Об уязвимостях сообщайте не в открытых issues, а как описано в [SECURITY.md](SECURITY.md).

Лицензия проекта пока не выбрана владельцем; до её появления присланный код остаётся в правовом
положении, определённом владельцем репозитория.
