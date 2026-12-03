# maptA

A diary where days live around your goals: goals keep the days.

**Live demo:** https://tulki.github.io/maptAflow/

## The idea

Days get lost. A week later it is hard to say what you did for a goal, and a month later it is impossible.
A goal is a good hook for memory: you remember a day better when you know what it was for.
maptA keeps every day you spent on a goal — when, on which part of it, and one line about what you remember.
Days are not stored on their own: they are gathered from the marks around each goal.

## How it works

1. **Create a goal** — what you are going for, how you will know you got there, and why. A goal can have a counter ("100 books") or none ("find a job"); without a counter there are no progress numbers anywhere.
2. **Break it into points and milestones** — on a **map** (a tree drawn left to right) or in a **list**. Points are circles, milestones are diamonds. A milestone counts toward the goal each time it happens: a mark on it means "it happened" (+1 × its weight), while marks on points are effort and never count.
3. **Mark a day** — on a point, a milestone or the goal itself: "Mark" in the panel, Space on the map, or a click on the icon in the list. Add one line about what you remember. Several marks a day are fine, each with its own time.
4. **Look back** — every node's panel lists its days, newest first. The **day view** (← date →) above the map and the list lights up what you marked on that day.
5. **Ask an AI** — the «Для ИИ» tab copies the whole goal as text an AI understands without explanations: the tree with a short `#code` on every node and every day. Paste the AI's answer back with «Вставить ответ»: maptA shows what it will add and adds only new points — it never changes, moves, closes or deletes anything, and one «Undo» takes it all back. Format: [docs/ai-format.md](docs/ai-format.md).

Only milestones ("Done" / "Didn't work out", with a reason) and goals ("Reached" / "Let go") can be closed. Points are never closed: they only collect days. A deleted point keeps its days in its goal.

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

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

## Team

- **Tukubayev Kudaibergen** ([tulki](https://github.com/tulki)) — product owner, lead developer
- **Alikhan Nurlanuly** ([Snappi258](https://github.com/Snappi258)) — UI developer

## License

[MIT](LICENSE)
