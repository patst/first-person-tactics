# src/core — the simulation core

- **Pure and deterministic.** No `three`, DOM, `window`, timers, `Math.random` or `Date.now` (ESLint enforces it). Randomness, once needed, comes from a seeded RNG stored in the state.
- **Fixed ticks.** The simulation only advances through `stepSim(state, input)` with `BALANCE.tickSeconds`. The app collects input into a `TickInput` per tick; the renderer interpolates between ticks and never changes state.
- **Plain data.** State is JSON-serializable (records and arrays; no classes, `Map` or `Set`), so ticks can be recorded and replayed (ADR-0003).
- **Real time, then turns.** Exploring runs in real time. In combat (`clock.combat`) the world is frozen in the player's turn and only the acting enemy (plus enemies not fighting) moves in the enemy turn (GDD §3.2). World things advance only by `clock.worldTime`; don't advance them with the real `dt` in the player's turn.
- **Numbers** go in `balance.ts` with a `GDD §x.y` reference.
