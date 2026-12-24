# First-person tactics

A first-person tactical soldier game for the browser, on desktop and phone. You play one soldier in a realistic 3D world. Exploring runs in real time. Once an enemy spots you or you fire, **combat goes turn by turn**: in your turn the world waits and you have two actions (a shot, a short run to cover, a reload…), then each enemy acts once.

It is the new direction of [round-based-game](https://github.com/patst/round-based-game).

**Play:** https://patst.github.io/first-person-tactics/

**State:** M1, the first fight in a grey-box yard: find the intel and get out past three enemies who see, hear and search for you, and shoot back. Plan: [docs/milestones/](docs/milestones/README.md).

**Controls:**

- **Desktop:** click to look with the mouse · W A S D to move · Shift to run · C to crouch · E or Enter ends your turn in combat · click an enemy to target it, click again to fire · 1–5 choose Snap / Head / Torso / Arms / Legs · R reload · B bandage · Esc frees the mouse.
- **Phone:** left thumb on the move stick (push to the rim to run) · drag the right half to look · tap an enemy, pick a shot next to it, then **Fire** · **Reload**, **Bandage**, **Crouch** and, in combat, **End turn** buttons.

## Development

```bash
npm install
npm run dev      # http://localhost:5173
npm run check    # lint, typecheck, unit tests, build, e2e
```

More: [docs/development.md](docs/development.md). Design: [docs/design/game-design.md](docs/design/game-design.md). Agents: [AGENTS.md](AGENTS.md).

## Licence

Code: MIT ([LICENSE](LICENSE)). Assets carry their own licences, listed next to them.
