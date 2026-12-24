# First-person tactics

A first-person tactical soldier game for the browser, on desktop and phone. You play one soldier in a realistic 3D world. It runs in real time, and in **focus mode** the world only moves while you move, which gives you time to aim and plan.

It is the new direction of [round-based-game](https://github.com/patst/round-based-game).

**Play:** https://patst.github.io/first-person-tactics/

**State:** M0, a grey-box test yard: moving, looking, crouching and focus mode. Plan: [docs/milestones/](docs/milestones/README.md).

**Controls:**

- **Desktop:** click to look with the mouse · W A S D to move · Shift to run · C to crouch · F or **Focus** for focus mode · Esc frees the mouse.
- **Phone:** left thumb on the move stick (push to the rim to run) · drag the right half to look · **Crouch** and **Focus** buttons.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run check    # lint, typecheck, unit tests, build, e2e
```

More: [docs/development.md](docs/development.md). Design: [docs/design/game-design.md](docs/design/game-design.md). Agents: [AGENTS.md](AGENTS.md).

## Licence

Code: MIT ([LICENSE](LICENSE)). Assets carry their own licences, listed next to them.
