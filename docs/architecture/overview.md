# Architecture overview

```
src/
  core/     pure simulation: types, fixed ticks, movement, focus clock, test world (ADR-0003)
  render/   three.js view: camera, lighting, meshes; reads state only (ADR-0002)
  app/      input collection, debug API (read-only, for e2e)
  ui/       HUD in the DOM (buttons, meter, stick), styles
  main.ts   boot and the game loop
e2e/        Playwright tests (desktop + phone profiles)
```

## Layers

| Layer     | May import            | Notes                                                                  |
| --------- | --------------------- | ---------------------------------------------------------------------- |
| `core/`   | nothing else          | No three.js, DOM, timers, `Math.random`, `Date.now` (ESLint)           |
| `ai/`     | `core/`               | Planned (M1): enemies decide through the same tick input as the player |
| `render/` | `core/`, three.js     | Never changes state                                                    |
| `app/`    | everything            | Turns browser events into `TickInput`                                  |
| `ui/`     | `core/` types, `app/` | DOM only                                                               |

## The game loop (`src/main.ts`)

1. Browser events go into `InputCollector` (`src/app/input.ts`).
2. Each animation frame adds the real time passed (capped at 0.25 s) to an accumulator and runs `stepSim(state, input.take())` once per 1/60 s in it.
3. `WorldView.render(prev, state, alpha)` draws, interpolating between the last two ticks.
4. `Hud.update(state, …)` shows the meter, stance and the touch stick.

## Time (GDD §3.2)

`stepClock` returns the world time that passed in a tick: the real tick outside focus; in focus, the tick times the player's activity (0 standing still, 1 running) plus a slice per action. Everything that is not the player advances by world time.
