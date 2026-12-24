# Architecture overview

```
src/
  core/     pure simulation: types, fixed ticks, movement, combat turns, sight and cover,
            combat, wounds, missions (ADR-0003)
  ai/       enemy brains: perception, path finding, behaviour states (GDD §4b)
  render/   three.js view: camera, lighting, meshes; reads state only (ADR-0002)
  app/      input collection, checkpoints (localStorage), debug API (read-only, for e2e)
  ui/       HUD in the DOM (buttons, meter, stick), styles
  main.ts   boot and the game loop
e2e/        Playwright tests (desktop + phone profiles)
```

## Layers

| Layer     | May import            | Notes                                                               |
| --------- | --------------------- | ------------------------------------------------------------------- |
| `core/`   | nothing else          | No three.js, DOM, timers, `Math.random`, `Date.now` (ESLint)        |
| `ai/`     | `core/`               | Pure too; `simpleBrain` is passed into `stepSim` as an `EnemyBrain` |
| `render/` | `core/`, three.js     | Never changes state                                                 |
| `app/`    | everything            | Turns browser events into `TickInput`                               |
| `ui/`     | `core/` types, `app/` | DOM only                                                            |

## The game loop (`src/main.ts`)

1. Browser events go into `InputCollector` (`src/app/input.ts`).
2. Each animation frame adds the real time passed (capped at 0.25 s) to an accumulator and runs `stepSim(state, input.take(), simpleBrain)` once per 1/60 s in it. `main.ts` reacts to the tick's `SimEvent`s (tracers, hit texts, toasts, checkpoints, the end screen).
3. `WorldView.render(prev, state, alpha, frameDt)` draws, interpolating between the last two ticks. `WorldView.pick(x, y)` ray-casts a tap onto the enemies' body-part meshes.
4. `Hud.update(…)` shows status, buttons, the target overlay and alert marks; it only forwards presses.

## Enemies (GDD §4b)

The core cannot import `ai/`, so `stepSim` takes an `EnemyBrain`: a pure function `(state, enemy, dt) → EnemyIntent` (mind, move direction, run, yaw, stance, fire). The core applies the intent with the same movement and shooting rules as for the player. Tests of the core use `idleBrain` or a small test brain; the game uses `simpleBrain` from `src/ai/brain.ts`. A shot's noise carries the target's id, and the brain sees the noises of the previous tick too, because shots resolve after the enemies have moved in a tick.

## Time (GDD §3.2)

Outside combat every tick is real time for everyone. `clock.combat` is set once an enemy fights or the player fires, and `stepSim` then runs one of two phases. In the player's turn world time stands still: the player walks (up to the move budget), and actions resolve at once and cost action points. In the enemy turn the fighting enemies act one by one, each in a short slot of world time, while enemies who are not fighting go on with their patrol or search. Shots the player fires in their turn are queued in `combat.heard` and delivered at the start of the enemy turn. When no enemy is fighting after an enemy turn, combat ends and real time resumes.
