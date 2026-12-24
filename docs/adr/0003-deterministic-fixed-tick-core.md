# ADR-0003: Deterministic simulation in fixed ticks

- **Status:** Proposed
- **Date:** 2026-12-24

## Context

The game runs in real time while exploring and goes turn by turn in combat (GDD §3.2). Its predecessor used a pure, command-based core, which made rules easy to test and kept multiplayer possible. A real-time game needs a different shape of the same idea.

## Options considered

1. **Pure core in fixed ticks** — `stepSim(state, input) → state` at 60 Hz; input is a plain `TickInput` per tick; the renderer interpolates. Deterministic, so tests, replays and later lockstep or rollback multiplayer work. Cons: every system must avoid hidden state, real time and `Math.random`.
2. **Logic in render objects** (update functions on three.js objects with the frame `dt`) — quick to start, the common style. Cons: hard to test, frame-rate dependent, no replays, multiplayer needs a rewrite.
3. **A physics engine as the source of truth** — realistic movement for free. Cons: most JS physics engines are not deterministic across machines; heavy for phones.

## Decision

We will keep the simulation in `src/core/` as a **pure, deterministic function of fixed ticks** (option 1). The core imports nothing from three.js, the DOM, timers or `Math.random`; ESLint enforces it. World time runs with the real time outside combat; in combat it stands still in the player's turn and runs in the enemy turn.

## Consequences

- Movement, collision and line of sight are our own simple geometry (circles and boxes, later a navigation mesh), not a physics engine.
- Floating-point results can still differ slightly between browsers; for multiplayer this needs care later (fixed-point or server authority).
- Animations and effects that don't affect rules may run in the renderer on frame time.
