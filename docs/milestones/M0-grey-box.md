# M0: Grey box (built)

Goal: prove the loop and the pipeline before any art. Status: **built** (2026-12-24).

| Area      | What exists                                                                                                              | Code                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------- |
| Core      | Fixed 60 Hz ticks, free movement with wall sliding, stances, look limits, focus clock and meter (GDD §3, §4.1)           | `src/core/`                     |
| Rendering | First-person camera, sky that also lights the scene, one sun with soft shadows, filmic tone mapping, phone quality level | `src/render/worldView.ts`       |
| Input     | Keyboard + pointer-lock mouse; touch move stick (left half) and drag-look (right half) (GDD §4.2)                        | `src/app/input.ts`              |
| HUD       | Crosshair, Crouch and Focus buttons (meter), focus vignette, hint text                                                   | `src/ui/hud.ts`                 |
| World     | 40 × 40 m test yard with walls and crates; a red marker patrols on world time to show focus freezing it                  | `src/core/` (now `scenario.ts`) |
| Delivery  | CI, GitHub Pages + PR previews, release zips (copied from round-based-game, ADR-0005, ADR-0006)                          | `.github/workflows/`            |
