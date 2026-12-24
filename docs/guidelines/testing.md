# Testing Guidelines

Two layers of automated tests. Both run in CI on every push (`docs/development.md`).

| Layer | Tool       | Location                              | Tests what                                                     |
| ----- | ---------- | ------------------------------------- | -------------------------------------------------------------- |
| Unit  | Vitest     | `src/**/*.test.ts` (next to the code) | Simulation core and AI: pure functions, no browser             |
| E2E   | Playwright | `e2e/*.spec.ts`                       | The built game in Chromium, desktop and phone (touch) profiles |

## Unit tests (`src/core`, `src/ai`)

- **Every rule has tests:** the normal case, the edge cases (a wall, the world bounds, an empty meter) and every limit.
- **Small worlds:** build a tiny `World` by hand in the test (a few boxes); use `createTestYard()` only for whole-simulation tests.
- **Determinism:** run the same inputs twice and compare the states (see `sim.test.ts`). Fixed seeds only, once there is randomness.
- **Purity checks:** assert the input state is unchanged.
- **Reference the design:** test names or comments cite the GDD section (`GDD §3.2`).
- **Regression first:** when fixing a bug, first add a test that fails.

## E2E tests (`e2e/`)

- **Drive the game like a player:** real keys, clicks and touches (`holdTouch` in `e2e/helpers.ts` sends CDP touch events, so multi-touch works).
- **`window.__fpt` is read-only** (`src/app/debugApi.ts`): read the state with `getState()`. Never add debug functions that change state; that would skip the code the test should cover.
- **Stable selectors:** HUD elements have `data-testid` attributes. Add one when you add a control.
- **Pointer lock** doesn't work in headless Chromium; mouse look is tested by hand. Touch look is tested on the mobile project.
- **Stale server:** Playwright reuses a server already running on the e2e port. Stop your own `vite preview` before `npm run e2e`, or you test an old build.
- **Both projects:** every test runs on `desktop` and `mobile` (Pixel 7, touch). Branch on `isMobile` where input differs.
- Keep e2e tests few and meaningful (one per user-visible flow). Rule details belong in unit tests.

## What a change needs

| Change                                 | Unit test | E2E test                                             |
| -------------------------------------- | --------- | ---------------------------------------------------- |
| New/changed rule or command in `core/` | ✔         | only if a new UI flow appears                        |
| AI behaviour                           | ✔         | –                                                    |
| New HUD control or input gesture       | –         | ✔                                                    |
| Rendering only (colours, meshes)       | –         | screenshot check by hand (skill `verify-in-browser`) |
| New asset or lighting change           | –         | screenshot check on desktop and phone, size budget   |
