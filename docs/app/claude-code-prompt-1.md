# Промпт 1 для Claude Code: каркас, ядро, хранение, минимальный интерфейс

Вставь всё, что ниже линии, в Claude Code, открытый в корне локального клона `tulki/maptAflow`.

---

Мы пересобираем проект maptAflow как веб-приложение с нуля. Прочитай полностью, прежде чем что-то делать:

1. `CLAUDE.md` — правила работы в этом репо.
2. `docs/format/SPEC.md` — формат файла и модель данных (главный источник по данным).
3. `docs/design/model-ru.md` — словарь и правила модели (версия 3, заморожена).
4. `docs/app/TZ.md` — ТЗ: архитектура, команды, экраны, этапы (главный источник по поведению и UI).

Работай **этапами**. Каждый этап — отдельная ветка от свежего `main`, маленькие коммиты, в конце этапа: `npm run typecheck && npm run test && npm run lint && npm run build` зелёные → push → pull request в `main` с описанием (что сделано, как проверить, что осталось) → **остановись и жди**, пока я не смёржу PR и не напишу «дальше». Не начинай следующий этап сам.

Перед началом проверь `git config user.name` и `git config user.email`. Если почта не похожа на мою личную (например, это `noreply@anthropic.com`) — остановись и скажи мне. Конфиг git не меняй.

Если в документах что-то неясно или противоречит друг другу — спроси, не угадывай. Ничего сверх ТЗ не добавляй.

## Этап 1 — каркас и контракты (ветка `chore/web-rebuild`)

ТЗ §3 и этап M0.

1. Удали старый код: `src-tauri/`, `src/`, `tests/`, `public/`, Tauri-зависимости и скрипты из `package.json`, `vite.config.ts`, `tsconfig*.json`, `index.html`. Старые `docs/concept.md` и `docs/tech.md` описывают прежнюю версию — перенеси их в `docs/archive/` и не опирайся на них. Остальные документы в `docs/`, `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `README.md`, `CLAUDE.md`, `.github/` не трогай (кроме воркфлоу ниже).
2. Новый каркас Vite + SolidJS + TypeScript (strict), структура папок из ТЗ §4.1: `src/core`, `src/format`, `src/storage`, `src/app`, `src/ui`.
3. Vitest, ESLint, Prettier; скрипты `dev`, `build`, `test`, `typecheck`, `lint`.
4. CI (`.github/workflows/`): замени старые воркфлоу одним `ci.yml` (typecheck, lint, test, build на PR и push) и `pages.yml` (деплой `main` на GitHub Pages; не забудь `base` в Vite под путь репо).
5. `.github/dependabot.yml`: экосистемы `npm` и `github-actions`, еженедельно.
6. **Контракты** (ТЗ этап 0.6): `src/core/model.ts` — все типы из SPEC (Node и все поля по типам, Status, NodeType, Mark, Entry, Doc, Attachment, все типы событий из SPEC §10.3 как размеченное объединение, Snapshot с индексами, ClockState). Плюс файлы модулей `core` (ids, hlc, reduce, tree, state, progress, rules, commands, todo, merge), `format` (mapta, schema, markdown) и `storage` (port) с **экспортируемыми сигнатурами** функций и `throw new Error('not implemented')` внутри. Сигнатуры — по ТЗ §4.3–4.5 и §6.
7. Пустой экран Solid «maptA» и одна проверка Vitest, чтобы CI был зелёным.

PR: «chore: rebuild as web app — scaffold and contracts».

## Этап 2 — ядро (ветка `feat/core`)

ТЗ этап M1. Реализуй все модули `src/core` по контрактам этапа 1.

- `ids`: UUIDv7 для объектов; ID отметки — UUIDv5 с пространством имён из SPEC §7.1 и именем `"<nodeId>/<YYYY-MM-DD>"`; ключи порядка через `fractional-indexing`.
- `hlc`: по SPEC §10.2.
- `reduce`: применение каждого типа события; `replay(events)` сортирует по `(hlc, device, id)`.
- `tree`, `state` (действующее состояние SPEC §6.4), `progress` (SPEC §9).
- `rules`: все проверки команд из ТЗ §6 + `validate(snapshot)` по SPEC §6.7; каждая ошибка — код + понятный текст на русском.
- `commands`: все команды ТЗ §6, каждая возвращает массив событий или ошибку; последствия в тот же момент (переоткрытие закрытого родителя при добавлении ребёнка, подход в отметку при «сделано» у `task`/`leading`).
- `todo`: `todoFor(date)`, `nextStep(goalId)` (ТЗ §5, §7.7).
- `merge`: SPEC §11.

Тесты: на каждое правило из `docs/design/model-ru.md` — хотя бы один тест; сценарии из ТЗ этапа 1.9 («Дюна» вес 6 → папка с частями, теннис, закрытие папки с повторяемой внутри и «Поднять выше», цель 100/100 с открытыми ведущими, бинарная цель без ведущих, отметка задним числом, слияние двух копий с одинаковой отметкой, перенос, создающий цикл при слиянии, часы одного устройства спешат на час). Покрытие `src/core` ≥ 90%.

PR: «feat(core): data model, rules, events, progress, merge».

## Этап 3 — формат и хранение (ветка `feat/format-storage`)

ТЗ этапы M2 и M3 (без задач со звёздочкой).

- `src/format`: JSON Schema (`schema/*.json`) для manifest, nodes, marks, attachments, events; `readMapta` / `writeMapta` через fflate; сохранение неизвестных полей (SPEC §4.4); фикстуры `fixtures/valid/` и `fixtures/invalid/` с тестами; `exportMarkdown` по ТЗ §4.4.
- `src/storage`: `StoragePort` и `IndexedDbStorage` на Dexie (таблицы из ТЗ §4.5), `navigator.storage.persist()`; для тестов — `fake-indexeddb`.
- `src/app`: store на сигналах Solid, `commands`, очередь плашек `notices`, синхронизация вкладок через `BroadcastChannel`; «Сохранить копию» и «Загрузить копию» со слиянием.

PR: «feat(format, storage): .mapta files, IndexedDB, app store».

## Этап 4 — минимальный интерфейс (ветка `feat/ui-minimal`)

ТЗ этап M4, **функционально и просто**: внешний вид потом доделает другой участник команды, поэтому:

- все цвета, шрифты, радиусы, отступы — только переменные в `src/ui/tokens.css` (базовые значения из ТЗ §8); ни одного цвета в компонентах;
- все строки — в `src/ui/strings.ts`;
- компоненты маленькие и отдельные (`Button`, `Field`, `Chip`, `Notice`, `BottomNav`, `NodeRow`), экраны собраны из них.

Экраны: Цели (ТЗ §7.1), Новая цель (§7.2), Вход в цель (§7.3), Тудушка (§7.7), Панель ноды (§7.5) с деревом окна **списком с отступами** вместо холста, Окно закрытия (§7.6), Данные (§7.11 без привязки файла). Навигация §7.12. PWA: манифест, иконки-заглушки, офлайн (`vite-plugin-pwa`).

Холст (этап M5), экраны День и История (M6), Для ИИ (M7) — **не делай**, это следующие промпты.

Проверь вручную сценарий приёмки ТЗ §11, шаги 1–8 и 12 (без холста). В описании PR перечисли, какие шаги прошли.

PR: «feat(ui): minimal screens on top of core».

## После каждого этапа

Коротко напиши: что сделано, какие решения ты принял сам и почему, что осталось неясным, какие вопросы ко мне.
