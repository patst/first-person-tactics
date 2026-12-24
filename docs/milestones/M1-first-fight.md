# M1: First fight (built)

Goal: the first playable fight, still in grey box: sneak, get spotted, shoot it out with hit chances, take wounds, and get out with the intel. Status: **built** (2026-12-24).

| Area     | What exists                                                                                                                                                                                                            | Code                                                                   |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Core     | Line of sight and physical cover against the world's boxes; hit chance, damage and crits from the old game (GDD §4.3); wounds, bleeding, limp, bandage (§4.4); actions on world time; mission, intel, extraction (§4c) | `src/core/sight.ts`, `combat.ts`, `wounds.ts`, `sim.ts`, `scenario.ts` |
| Focus    | Starts by itself on an enemy's first shot at you and when you are spotted closer than 8 m (§3.2); an action under way keeps world time running                                                                         | `src/core/sim.ts`, `clock.ts`                                          |
| AI       | Cone of sight with an awareness meter, hearing of shots and footsteps, patrol → suspicious → search → fight, cover seeking, A\* paths on a 0.5 m grid (§4b)                                                            | `src/ai/`                                                              |
| Shooting | Tap or click an enemy: brackets, distance and five chips (Snap, Head, Torso, Arms, Legs) with hit chances beside it; Fire at the thumb; keys 1–5 and a second click on desktop                                         | `src/ui/hud.ts`, `src/main.ts`, `src/render/worldView.ts` (`pick`)     |
| Feedback | Tracers, recoil, hit and miss texts, a red flash when hit, darker screen edges while bleeding, "?" and "!" over alerted enemies, toasts                                                                                | `src/render/`, `src/ui/`                                               |
| World    | Grey-box enemy figures with one mesh per body part, a grey-box carbine in view, the intel case, the green extraction area                                                                                              | `src/render/enemyFigure.ts`, `worldView.ts`                            |
| Saving   | Checkpoints at the start and on picking up the intel, kept in localStorage (own key per PR preview); retry after being downed; reload resumes                                                                          | `src/app/persistence.ts`                                               |
| Tests    | Unit tests for sight, combat, wounds, the sim, perception, paths and the brain; e2e for target overlay, firing, reloading, HUD and checkpoints on desktop and phone                                                    | `src/**/*.test.ts`, `e2e/fight.spec.ts`                                |

## Test missions

`?mission=yard` (the default) is the real mission. `?mission=range` puts one enemy 10 m ahead, facing away, for tests. `?seed=n` fixes the RNG. A URL with `?mission=` always starts fresh; without it, a saved checkpoint resumes.

## Not in M1

- A first-person arms model and enemy animations (M2, with the realistic assets).
- Sound (M3). Enemies hear the rules' noises, but you don't hear anything yet.
- Shadow or light levels affecting how fast you are spotted.
- Enemies bandaging or retreating when hurt.
