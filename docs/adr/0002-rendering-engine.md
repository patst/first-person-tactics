# ADR-0002: Rendering engine — three.js for a realistic first-person view

- **Status:** Proposed
- **Date:** 2026-12-24

## Context

The game shows one soldier in first person in a realistic 3D world (GDD §1). Requirements:

- It runs in desktop **and** phone browsers; desktop aims for near-photoreal, phones get the same game with lower quality (GDD §5, Q4).
- Assets come from free / CC0 sources first (Poly Haven, ambientCG, Mixamo; Q6).
- The simulation core is engine-agnostic TypeScript (ADR-0003), so the engine is the view and input layer.
- AI agents do much of the work: text-based, typed, well-documented APIs beat visual editors and binary scene files.
- The predecessor, round-based-game, already runs three.js, Vite and Playwright in CI.

What a browser can do, whatever the engine:

| Feature                                                         | Desktop | Phone                                                   |
| --------------------------------------------------------------- | ------- | ------------------------------------------------------- |
| Physically based materials, image-based light, filmic tone mapping | yes   | yes                                                     |
| Soft shadow maps from one sun, baked light maps                 | yes     | yes, smaller shadow maps                                |
| Post effects (ambient occlusion, anti-aliasing, bloom)          | yes     | some, at a lower resolution                             |
| Scanned high-detail assets                                      | yes     | limited by tab memory (roughly 1–2 GB) and download size |
| Real-time ray tracing / Nanite-like geometry (Unreal Engine 5 level) | no  | no                                                      |

## Options considered

1. **three.js (r187)** — WebGL 2 renderer plus a WebGPU renderer with automatic WebGL fallback, PBR materials, glTF with Draco/Meshopt/KTX2, skinned animation, post effects in the addons. Huge ecosystem, typed, already in use. Cons: no editor and no built-in physics or character controller; we write or add those.
2. **Babylon.js** — similar rendering quality, with more built in (physics, inspector, first-person camera). Cons: a move away from known code and tooling; bigger bundle.
3. **PlayCanvas** — very good phone performance and an online editor. Cons: the editor workflow suits agents badly; the engine-only path has fewer examples.
4. **Unity WebGL / Godot web export** — editor-centric, large downloads, weak on phone browsers; Unreal no longer exports to the web.

## Decision

We use **three.js** with the WebGL 2 renderer for now, and plan to switch to its WebGPU renderer (with WebGL fallback) once post effects there are stable on phones. Realism comes from the asset pipeline, baked lighting and post effects, with quality levels per device.

## Consequences

- The realism limit is the hardware in a browser, not the engine: "hyper-realistic" means good scanned assets, good light and careful budgets.
- We write the first-person controller and collision ourselves (M0), and pick a navigation mesh library and maybe a physics library later (new ADRs if they are hard to reverse).
- An asset pipeline (glTF transform, texture compression) and a size budget are needed before M2.
- If phones can't hold the target look, the fallback is a stronger quality split, not a new engine.
