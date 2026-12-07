# maptA

A diary where days live around your goals: goals keep the days.

**Live demo:** https://tulki.github.io/maptAflow/

## The idea

Days get lost. A week later it is hard to say what you did for a goal, and a month later it is impossible.
A goal is a good hook for memory: you remember a day better when you know what it was for.
maptA keeps every day you spent on a goal — when, on which part of it, and one line about what you remember.
Days are not stored on their own: they are gathered from the marks around each goal.

**The solution:** a calm, offline tree of goals where every day you spend on a goal leaves a mark you can come back to — and your data never leaves your device.

## How it works

1. **Create a goal** — what you are going for, how you will know you got there, and why. A goal can have a counter ("100 books") or none ("find a job"); without a counter there are no progress numbers anywhere.
2. **Break it into points and milestones** — on a **map** (a tree drawn left to right) or in a **list**. Points are circles, milestones are diamonds. A milestone counts toward the goal each time it happens: a mark on it means "it happened" (+1 × its weight), while marks on points are effort and never count.
3. **Mark a day** — on a point, a milestone or the goal itself: "Mark" in the panel, Space on the map, or a click on the icon in the list. Add one line about what you remember. Several marks a day are fine, each with its own time.
4. **Look back** — every node's panel lists its days, newest first. The **day view** (← date →) above the map and the list lights up what you marked on that day.
5. **Ask an AI** — the «Для ИИ» tab copies the whole goal as text an AI understands without explanations: the tree with a short `#code` on every node and every day. Paste the AI's answer back with «Вставить ответ»: maptA shows what it will add and adds only new points — it never changes, moves, closes or deletes anything, and one «Undo» takes it all back. Format: [docs/ai-format.md](docs/ai-format.md).

Only milestones ("Done" / "Didn't work out", with a reason) and goals ("Reached" / "Let go") can be closed. Points are never closed: they only collect days. A deleted point keeps its days in its goal.

## How to use (step by step)

1. Open the [live demo](https://tulki.github.io/maptAflow/) — nothing to install or sign up for; on a phone you can add it to the home screen.
2. Press **«+ Новая цель»** and fill in what you are going for, how you will know you got there, and why.
3. Add points and milestones under the goal in the **list** or on the **map**.
4. Select a node and press **«Отметить …»** in its panel (Space on the map) — write one line about the day.
5. Open the **«Для ИИ»** tab and copy the goal to ask any AI for advice; paste its answer back to add the suggested points.
6. Open **«Данные и копии»** and press **«Сохранить копию (.mapta)»** to keep a backup or move to another device.

## Screenshots

![The map with the day view on](docs/screenshots/app/map-day-view.png)

![The list with a point's panel and its days](docs/screenshots/app/list-panel.png)

## Run locally

Requires Node.js ≥ 22.12.

```bash
npm ci
npm run dev       # local dev server
npm test          # Vitest
npm run lint      # ESLint + Prettier
npm run build     # production build
```

`npm run typecheck` runs the TypeScript compiler without emitting files.

## Tech

TypeScript, SolidJS, PixiJS (the map canvas), Dexie (IndexedDB), Vite, PWA (works offline).
Local-first: no backend, no accounts.

## Docs

- [Model and rules](docs/design/model-ru.md) (Russian) — glossary and data rules.
- [File format](docs/format/SPEC.md) — the `.mapta` format, the source of truth for data.
- [Specification](docs/app/TZ.md) (Russian) — what the app does, architecture, screens.
- [Visual language](docs/design/v3/README.md) (Russian) — paper, ink, type and shapes.

## Data & privacy

Your data stays in your browser (IndexedDB). Nothing is sent anywhere: no analytics, no server.
You can save a copy as a `.mapta` file and load it on another device; copies merge without losing anything.
`.mapta` is an open format — a ZIP of readable JSON and Markdown, with JSON Schemas in [`src/format/schema/`](src/format/schema/).

## SDG alignment

maptA relates to the UN Sustainable Development Goals. The link is indirect: we do not claim a measured impact.

- **SDG 4 Quality Education — targets 4.4 and 4.7.** Lifelong learning: a learning goal ("learn Python", "pass IELTS") becomes a tree of steps, and every day spent on it is recorded, so a learner can see their own path and plan the next step.
- **SDG 3 Good Health and Well-being — target 3.4.** A calm tool for mental well-being: no streaks, no notifications, no red, no scolding. It helps you remember your own path instead of pushing you.

## Digital Public Good

We follow the [DPG Standard](https://digitalpublicgoods.net/standard/). **DPG Registry submission planned.**

| # | Indicator | How maptA meets it |
|---|-----------|--------------------|
| 1 | SDG relevance | SDG 4 (4.4, 4.7) and SDG 3 (3.4) — see [SDG alignment](#sdg-alignment). |
| 2 | Open licence | Code under the [MIT License](LICENSE); data in the open `.mapta` format with a public [spec](docs/format/SPEC.md) and JSON Schemas. |
| 3 | Clear ownership | Owned by the team below, copyright in [LICENSE](LICENSE); all work is public on GitHub. |
| 4 | Platform independence | A PWA in any modern browser, works offline; no accounts, no backend, no proprietary services. |
| 5 | Documentation | This README, [CONTRIBUTING.md](CONTRIBUTING.md), the [file format](docs/format/SPEC.md), the [specification](docs/app/TZ.md) and the [model](docs/design/model-ru.md). |
| 6 | Data extraction | Export everything as `.mapta` (a ZIP of JSON and Markdown) or as plain text via «Для ИИ»; import merges copies without loss. |
| 7 | Privacy & applicable laws | Data never leaves the device: no analytics, no tracking, no personal data collected by us. |
| 8 | Standards & best practices | TypeScript strict, Vitest tests, ESLint + Prettier, CI on every pull request, Dependabot, JSON Schema, reviewed pull requests. |
| 9 | Do no harm | [Code of Conduct](CODE_OF_CONDUCT.md); no dark patterns, streaks or notifications; full reset («Стереть всё на этом устройстве»). |

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). In short:

1. Fork the repository and create a branch (`fix/…` or `feature/…`).
2. Open a pull request to `main` using the template.
3. CI (typecheck, lint, tests, build) must be green; then a maintainer reviews and merges.

Security issues: see [SECURITY.md](SECURITY.md).

## Team & roles

- **Tukubayev Kudaibergen** ([tulki](https://github.com/tulki)) — product owner, architect, lead developer: the idea, the data model and the `.mapta` format, core logic, storage, «Для ИИ», the model of days, UI simplification, the specification, CI and GitHub Pages, reviews and merges.
- **Alikhan Nurlanuly** ([Snappi258](https://github.com/Snappi258)) — UI developer: design v2 tokens and mockups, the first desktop layout and the Today screen, the PixiJS map (layout, camera, keys, minimap), screenshots.

## AI usage

We used AI tools openly; product decisions were made by the team.

- **Claude Code** — an agent working in this repository from our prompts. Every change it made is a pull request that we reviewed and merged.
- **Claude (chat)** — planning, writing prompts, reviewing diffs.
- **An AI coding agent** — used by Alikhan for UI tasks.
- **Gemini** — a live test of the «Для ИИ» export on 4 real goals.

## License

maptA is released under the [MIT License](LICENSE). It lets anyone use, copy, change, merge, publish, distribute, sublicense and sell the software, as long as the copyright and licence notice stay with it; it comes without warranty.
We chose MIT because it is short, simple and permissive: it gives the lowest barrier to reuse, which suits a public good.
