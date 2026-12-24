# Milestones and implementation plan

Each milestone ends with something playable on Pages. Estimates are rough, for one developer with agent help.

| #   | Milestone                  | Content                                                                                                                                                                                                                                                                | Needs answers |
| --- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| M0  | [Grey box](M0-grey-box.md) | Movement, look, crouch, focus mode, the delivery pipeline. **Built.**                                                                                                                                                                                                  | –             |
| M1  | First fight                | Weapon in view (first-person arms from a free model), firing and reloading as actions, hits (Q11, Q12). One enemy type: patrol, sight + hearing, cover, shoot back (Q13). Navigation mesh, ray-cast line of sight. Focus mode starts on the first shot (Q9). Win/lose. | Q9, Q11–Q13   |
| M2  | Realistic look             | One real location from CC0 assets (Q16): glTF pipeline (Draco/Meshopt meshes, KTX2 textures), baked light, ambient occlusion and anti-aliasing post effects, a quality setting with automatic downgrade by frame time, loading screen and caching.                     | Q16           |
| M3  | A real mission             | Objective + extraction (Q14), several enemies with roles, sound (footsteps, gunfire, direction), checkpoints (Q15), mission end screen.                                                                                                                                | Q14, Q15      |
| M4  | Avatar                     | Customization (name, look, loadout), a body you see when you look down, wounds visible.                                                                                                                                                                                | later         |

## What it takes, by area

1. **Simulation core (`src/core/`):** stays pure and deterministic (ADR-0003). It grows by enemies, projectiles, line of sight (ray against boxes, later the navigation mesh), damage, and a seeded RNG.
2. **Rendering (`src/render/`):** asset loading (GLTFLoader + Draco/Meshopt + KTX2), animation (skinned meshes, Mixamo clips), post effects (`three/addons` EffectComposer: SSAO/GTAO, SMAA, bloom), quality levels.
3. **Assets:** a scripted pipeline (`gltf-transform`) that shrinks and compresses every model and texture, with a size budget per level (desktop about 150 MB, phone about 60 MB).
4. **AI (`src/ai/`):** perception (cone of sight, hearing radius), states (patrol, alert, search, fight), path finding on a navigation mesh (e.g. `recast-navigation` for JS).
5. **Input and HUD:** fire, reload and aim buttons; tap-to-aim at an enemy in focus mode.
6. **Audio:** Web Audio with positional sound (three.js `PositionalAudio`).
7. **Performance on phones:** frame-time budget, levels of detail, texture limits, pausing in background tabs.
