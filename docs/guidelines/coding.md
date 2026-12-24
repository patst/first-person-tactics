# Coding Guidelines

These apply once code exists. The stack follows ADR-0002 (TypeScript, Vite, three.js) and ADR-0005 (Vitest, Playwright). Testing rules: [testing.md](testing.md).

## Language & tooling

- TypeScript `strict: true`, and also `noUncheckedIndexedAccess`. No `any`; use `unknown` and narrow it.
- ES modules only. Formatting via Prettier. Linting via ESLint, with an import-boundary rule that stops `core/` from importing the other layers.
- Prefer named exports. Use one main concept per file.

## Simulation core (`src/core/`)

- **Pure and deterministic.** Do not use `Math.random`, `Date.now`, the DOM, `window` or timers. Randomness, once needed, comes from a seeded RNG in the state.
- **Fixed ticks.** All rules run inside `stepSim(state, input)`; a tick is `BALANCE.tickSeconds`. Never pass the frame time into the core.
- **State is plain data.** Use no classes with behaviour in `SimState`, and no `Map`/`Set` (use records and arrays), so that the state serializes to JSON.
- **Immutability:** a step returns a new state and leaves its input unchanged.
- **Input is data.** Everything the player (and later the AI) does in a tick is a field of `TickInput`.
- **Reference the spec:** formulas carry a comment like `// GDD §4.1`.
- Numbers that balancing will tune (AP costs, ranges, damage) go in `src/core/balance.ts`, not inline.

## Testing

See [testing.md](testing.md). In short: every rule in `core/` has unit tests; user-visible flows have e2e tests; bug fixes start with a failing test.

## Rendering & UI

- The render layer never changes `SimState`. It reads it and interpolates between ticks.
- Every interaction works with touch: no logic depends on hover or right-click. Touch targets are at least 44×44 CSS px.
- Mobile performance: keep draw calls low (instancing, merged static geometry), respect the quality level (`pickQuality`), and measure frame time on a real phone for heavy changes.
- Assets: glTF only, compressed (Draco/Meshopt, KTX2); record source and licence next to each file.

## Commits

- Small, focused commits in imperative mood (`Add line-of-sight check`).
- Code and the docs it affects (GDD, ADR, AGENTS.md) change in the same commit.
