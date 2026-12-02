# Contributing to maptAflow

Big goals become doable when they are split into small steps.
Contributing works the same way: you do not need to understand the whole project to help with one leaf.

## Ways to help

- **Report a bug.** Open an issue: what you did, what you expected, what happened.
- **Suggest an idea.** Open an issue with the `idea` label and explain the problem it solves.
- **Improve the docs.** Typos and unclear sentences count. See `README.md` and `docs/`.
- **Write code.** Pick an open issue or open one first, so we agree before you start.

## How to send a change

1. Fork the repository.
2. Create a branch: `git checkout -b fix/short-name` or `feature/short-name`.
3. Make one change per branch and keep commits small and clear.
4. Push the branch and open a pull request to `main`.
5. In the pull request, say **what** you changed and **why**.

The maintainer reviews every pull request and may ask for changes. That is normal.

## Project setup

The stack is TypeScript, SolidJS (UI), PixiJS (the map canvas), Dexie (IndexedDB) and Vite; the app is a PWA with no backend.
You need Node.js ≥ 22.12.

```bash
npm ci            # install dependencies
npm run dev       # local dev server
npm test          # Vitest
npm run lint      # ESLint + Prettier
npm run build     # production build
```

Before you open a pull request, run `npm run typecheck && npm test && npm run lint`.
CI runs typecheck, lint, tests and the build on every pull request; `main` is deployed to GitHub Pages.
Dependabot keeps npm packages and GitHub Actions up to date.

Read `CLAUDE.md` for the layers of the code, and `docs/` for the model (`docs/design/model-ru.md`), the file format (`docs/format/SPEC.md`) and the specification (`docs/app/TZ.md`).

## Rules

- Follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- By contributing, you agree that your work is released under the [MIT License](LICENSE).
