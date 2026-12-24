# AGENTS.md

Instructions for AI coding agents (Claude Code, Codex, Copilot, …) working in this repository.
Humans: see [README.md](README.md). Keep this file short — link to docs instead of copying them.

## What this project is

A first-person tactical game in the browser, on phones and desktops: you play one soldier in a realistic 3D world.
Exploring runs in real time; **combat goes turn by turn** (your turn with two actions while the world waits, then each enemy acts once).
It continues the ideas of [patst/round-based-game](https://github.com/patst/round-based-game), in a new direction.
Stack: TypeScript, Vite, three.js, Vitest, Playwright (ADR-0002, ADR-0005).

## Where things live

| Topic                                       | Location                                                       |
| ------------------------------------------- | -------------------------------------------------------------- |
| Game design (source of truth for rules)     | [docs/design/game-design.md](docs/design/game-design.md)       |
| Open design questions                       | [docs/design/open-questions.md](docs/design/open-questions.md) |
| Architecture & source map                   | [docs/architecture/overview.md](docs/architecture/overview.md) |
| Architecture Decision Records               | [docs/adr/](docs/adr/)                                         |
| Run, test, release, deploy                  | [docs/development.md](docs/development.md)                     |
| Coding / testing / documentation guidelines | [docs/guidelines/](docs/guidelines/)                           |
| Milestones and implementation plan          | [docs/milestones/](docs/milestones/)                           |

## Rules that are not obvious from the code

1. **The simulation core stays pure.** `src/core/` holds the rules and imports nothing from three.js, the DOM, timers or `Math.random`. It advances only in fixed ticks: `stepSim(state, input)`. ESLint enforces this. Details: `src/core/AGENTS.md`.
2. **Real time, then turns.** Outside combat everything runs in real time; in combat the world waits in the player's turn and enemies act one by one in theirs (GDD §3.2).
3. **The renderer only reads state.** It interpolates between ticks and never changes state.
4. **Design before code.** A gameplay change that is not in `docs/design/game-design.md` goes there first (skill: `update-game-design`). Code references the GDD section (e.g. `// GDD §4.1`). Tunable numbers live in `src/core/balance.ts`.
5. **A decision that is hard to reverse gets an ADR** (skill: `new-adr`). Do not edit an accepted ADR. Supersede it with a new one.
6. **Mobile is a first-class target.** Every action works with touch alone (twin sticks + buttons), without hover or right-click. Touch targets ≥ 44 px. Phones get lower quality settings, never fewer features.
7. **`window.__fpt` is read-only.** It exists for e2e tests; never add functions that change state to it.
8. **Assets:** only assets whose licence allows redistribution in a public web build (CC0 first, GDD §5). Record the source and licence of every asset next to it.

## Workflow

- When a design question is undecided, do not guess. Add it to `docs/design/open-questions.md` and ask the user.
- Keep the docs in the same commit as the code change they describe.
- Check visual changes in a real browser (skill: `verify-in-browser`).
- Before you finish: `npm run check` must pass.

## Commands

```bash
npm install          # once
npm run dev          # dev server (http://localhost:5173)
npm test             # unit tests (Vitest)
npm run e2e          # e2e tests (Playwright; builds + serves automatically)
npm run lint         # ESLint incl. layer rules
npm run typecheck    # tsc --noEmit
npm run format       # Prettier
npm run check        # everything CI runs
```

If Playwright can't find its browser: `npx playwright install chromium`, or set `PW_CHROMIUM_PATH` to an existing Chromium.
