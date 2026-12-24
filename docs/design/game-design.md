# Game Design Document

Source of truth for the rules. Status tags: **[Decided]** (by the product owner), **[Proposed]** (a suggestion, may change), **[Open]** (see [open-questions.md](open-questions.md)).
This game starts a new direction after the isometric squad game [patst/round-based-game](https://github.com/patst/round-based-game). Mechanics proven there (hit chance, body parts, bleeding, cover) may come over, but only through this document.

## 1. Vision

- [Decided] You play **one soldier**, your avatar, seen **in first person** in a **realistic 3D world** (Q7). Customizing the avatar comes later.
- [Decided] It runs in the browser on **desktop and phone** (§5).
- [Decided] Setting: **modern / near present**, with firearms and real-world places (Q5).

### 1.1 Pillars

1. **Tension, not reflexes.** Real time while you explore; in a fight you can slow the world down to think (focus mode, §3.2).
2. **Being one person counts.** Sight, sound, cover and wounds are physical: what you see is what you know.
3. **Plays everywhere.** Every action works with touch alone, without hover or right-click.

## 2. Scope of the first versions

- [Decided] **Solo:** only your avatar, no squad mates for now (Q3). AI companions may come later.
- [Proposed] Short missions on a small map (about 100 × 100 m): get in, reach or clear an objective, get out.

## 3. Time

### 3.1 Simulation

- [Proposed] The simulation runs in fixed ticks of 1/60 s and is deterministic: the same start and the same inputs give the same result (ADR-0003). The renderer interpolates between ticks.

### 3.2 Focus mode

- [Decided] **Real time with a focus mode** (Q1, Q1b): exploring and sneaking run in real time. In focus, the world's time only passes while you move or act. Standing still is a full pause, for aiming and planning. A **focus meter** limits it so it stays tense.
- [Proposed] Your own body moves at normal speed in focus; enemies, projectiles and effects run on world time. World time passes in proportion to your speed (running = real time, walking ≈ half).
- [Proposed] An action (a shot, a reload) lets a fixed slice of world time pass (0.25 s).
- [Proposed] The meter holds 100 and drains 12 per real second while focus is on, so about 8 s of real thinking time. It refills 5 per second while focus is off. Focus needs at least 20 to start, and ends by itself when the meter is empty.
- [Open] Does focus start by itself when you are shot at or spotted? (Q9)
- [Open] Does looking around cost world time in focus? M0: no. (Q10)

## 4. The soldier

### 4.1 Movement

- [Decided] **Free movement** (Q2): walk, run and crouch freely; cover is wherever the geometry is. There is no tile grid.
- [Proposed] Speeds: walk 2.2 m/s, run 4.5 m/s, crouched 1.2 m/s. Eye height 1.65 m standing, 1.05 m crouched. The soldier is a circle of 0.3 m radius and slides along walls.
- [Proposed] Later: leaning around corners, going prone, vaulting low cover.

### 4.2 Controls

- [Decided] **Phone:** twin sticks plus tap actions (Q8). The left thumb is a move stick (it appears where the thumb lands), dragging on the right half looks around, and buttons crouch, fire and switch focus. In focus mode, tapping an enemy aims at it.
- [Proposed] **Desktop:** click to capture the mouse (pointer lock) and look; W A S D to move, Shift to run, C to crouch, F for focus, left click to fire (later), Esc frees the mouse.
- [Proposed] A move stick pushed to its rim runs.

### 4.3 Combat

- [Open] Shooting model: hit chance like the old game, or physical aim with spread and recoil? (Q11)
- [Open] Wounds and health: body parts, bleeding and bandages as in the old game? (Q12)

## 5. Look and technology

- [Decided] **Desktop near-photoreal, phones scaled down** (Q4): one game, with quality levels per device (fewer effects, smaller textures, cheaper shadows on phones).
- [Decided] **Free / CC0 assets first** (Q6): Poly Haven (scanned models, textures, sky images), ambientCG, Mixamo animations. Soldiers and weapons are the weak spot; a few cheap purchases may follow after a separate decision.
- [Proposed] Engine: three.js stays (ADR-0002). See ADR-0002 for what is realistic in a browser on a phone.

## 6. Milestones

See [docs/milestones/](../milestones/). M0 is the grey-box test yard: moving, looking, crouching and focus mode.

## 9. Decision log

| Date       | Decision                                                                                                       | Where         |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ------------- |
| 2026-12-24 | New direction: one soldier in first person in a realistic 3D world, in a new repository                        | §1, Q7        |
| 2026-12-24 | Real time with a focus mode (the world moves only when you move), limited by a meter                           | §3.2, Q1, Q1b |
| 2026-12-24 | Free movement; solo; modern setting; desktop near-photoreal with phones scaled; free assets first; twin sticks | §2–§5, Q2–Q8  |
