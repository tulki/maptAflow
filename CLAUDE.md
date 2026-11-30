# maptAflow — notes for AI coding agents

maptA is a local-first web app (PWA) where a person keeps goals as trees and records the days spent on them. No server, no accounts. Data lives in the browser (IndexedDB) and in an open `.mapta` file format.

## Read first

- `docs/format/SPEC.md` — the file format and data model. **Source of truth for data.**
- `docs/design/model-ru.md` — glossary and rules (Russian), frozen version 3.
- `docs/app/TZ.md` — what the app does, architecture, screens, milestones (Russian). **Source of truth for UI and behaviour.**

If SPEC and TZ disagree on data, SPEC wins. If something is ambiguous, ask the human instead of guessing. Do not invent features that are not in TZ.

## Stack

Vite · SolidJS · TypeScript (strict) · PixiJS 8 (map canvas) · Dexie (IndexedDB) · fflate (zip) · uuid (v7, v5) · fractional-indexing · ajv (JSON Schema) · vite-plugin-pwa · Vitest · ESLint + Prettier.

## Layers (dependencies only point down)

```
src/ui/        Solid screens and components, Pixi canvas
src/app/       store (signals), commands, tab sync, notices
src/storage/   StoragePort + adapters (IndexedDB; file binding later)
src/format/    .mapta read/write, JSON Schemas, Markdown export
src/core/      pure logic: model, ids, hlc, reduce, tree, state, progress, rules, commands, todo, merge
```

- `src/core` and `src/format` MUST NOT import browser APIs, Solid, Pixi or Dexie. They run and are tested in Node.
- The UI never mutates data. Every change goes through `app/commands`, which calls `core/commands`, which returns events.
- Events are created only by commands, at the moment of the action. Replaying events never creates new events.
- Effective state (removed / closed with ancestor) and progress are always computed, never stored.
- Nothing is physically deleted: use `removed: true`.

## UI conventions

- All colours, radii, spacing and fonts are CSS variables in `src/ui/tokens.css`. No literal colours in components.
- All user-facing strings live in `src/ui/strings.ts` (Russian now, English later).
- No red anywhere. No streaks, no scolding, no push notifications.
- Real `<button>`, `<label>`, `<input>`; touch targets ≥ 44px; contrast ≥ 4.5:1.

## Commands

```
npm run dev        # local dev server
npm run build      # production build
npm run test       # Vitest
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint
```

Before every commit: `npm run typecheck && npm run test && npm run lint` must pass.

## Git

- Don't change `git config` unless the human asks. Commits must be authored by the human's GitHub identity, not noreply@anthropic.com.
- Small commits, Conventional Commits style (`feat(core): …`, `test(core): …`, `chore: …`).
- One milestone (or sub-milestone) per branch and pull request. Do not push to `main` directly.
- Commit messages and code comments in English.
