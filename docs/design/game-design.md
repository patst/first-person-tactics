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
- [Decided] Focus **starts by itself** when an enemy first shoots at you, if the meter allows (Q9). [Proposed] Being spotted at close range (under 8 m) also starts it. You can always switch it off.
- [Decided] **Looking around is free** in focus: turning your head never lets world time pass (Q10).

## 4. The soldier

### 4.1 Movement

- [Decided] **Free movement** (Q2): walk, run and crouch freely; cover is wherever the geometry is. There is no tile grid.
- [Proposed] Speeds: walk 2.2 m/s, run 4.5 m/s, crouched 1.2 m/s. Eye height 1.65 m standing, 1.05 m crouched. The soldier is a circle of 0.3 m radius and slides along walls.
- [Proposed] Later: leaning around corners, going prone, vaulting low cover.

### 4.2 Controls

- [Decided] **Phone:** twin sticks plus tap actions (Q8). The left thumb is a move stick (it appears where the thumb lands), dragging on the right half looks around, and buttons crouch, fire and switch focus. In focus mode, tapping an enemy aims at it.
- [Proposed] **Desktop:** click to capture the mouse (pointer lock) and look; W A S D to move, Shift to run, C to crouch, F for focus, left click to fire (later), Esc frees the mouse.
- [Proposed] A move stick pushed to its rim runs.

### 4.3 Shooting

- [Decided] **Hit chance like the old game** (Q11): a shot rolls against a hit chance, it does not fly where the crosshair points. [Proposed] The factors come over from round-based-game's combat rules: distance against the weapon's effective range, cover between shooter and target, stance, the body part aimed at, and Snap vs. Aimed. Every roll uses the seeded RNG in the state (ADR-0003).
- [Decided] **Taking a shot** (Q17): tap or click an enemy to pick it as your target. The choices (Snap / Aimed, body part, hit chance) appear in an **in-world overlay** around that enemy, not a separate panel, so the view stays immersive. Then fire.
- [Proposed] The overlay: thin brackets around the target, body-part markers on the figure itself (tap one to aim at it), and the hit chance beside it, with a Fire button at the thumb. It fades when you look away or the target leaves sight.
- [Proposed] Without Action Points, shots cost time: a Snap shot lets 0.25 s of world time pass in focus, an Aimed shot 0.6 s. In real time, an Aimed shot takes that long to fire.

### 4.4 Wounds

- [Decided] **Body parts with effects** (Q12), for you and enemies: hits land on head, torso, arms or legs, can cause bleeding, and bandages stop it (as in the old game). Wounds also have effects you feel.
- [Proposed] A leg wound slows you (limp, −30 % speed); an arm wound lowers your hit chance (−15 %); bleeding blurs and darkens the screen edges. Numbers come over from the old combat rules where they exist.

## 4b. Enemies

- [Decided] **Sight and hearing, and they search** (Q13): enemies see you in a view cone and hear shots and running. Once alerted they go to where they last saw or heard you and search.
- [Proposed] Sight: a 110° cone up to 40 m; crouching, shadow and distance make you slower to spot. Hearing: shots about 60 m, running 10 m, walking 4 m, crouched walking silent. States: patrol → suspicious → search → fight.

## 4c. Missions and saving

- [Decided] The first mission type is **reach and extract** (Q14): get to an objective and out at the extraction point; fighting is optional. "Clear the area" may come later.
- [Decided] **Checkpoints** (Q15): the game saves at the mission start and when the objective is reached; dying restarts at the last checkpoint.

## 5. Look and technology

- [Decided] **Desktop near-photoreal, phones scaled down** (Q4): one game, with quality levels per device (fewer effects, smaller textures, cheaper shadows on phones).
- [Decided] **Free / CC0 assets first** (Q6): Poly Haven (scanned models, textures, sky images), ambientCG, Mixamo animations. Soldiers and weapons are the weak spot; a few cheap purchases may follow after a separate decision.
- [Decided] The first realistic location is an **industrial yard** (Q16): containers, concrete, fences, a warehouse.
- [Proposed] Engine: three.js stays (ADR-0002). See ADR-0002 for what is realistic in a browser on a phone.

## 6. Milestones

See [docs/milestones/](../milestones/). M0 is the grey-box test yard: moving, looking, crouching and focus mode.

## 9. Decision log

| Date       | Decision                                                                                                       | Where         |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ------------- |
| 2026-12-24 | New direction: one soldier in first person in a realistic 3D world, in a new repository                        | §1, Q7        |
| 2026-12-24 | Real time with a focus mode (the world moves only when you move), limited by a meter                           | §3.2, Q1, Q1b |
| 2026-12-24 | Free movement; solo; modern setting; desktop near-photoreal with phones scaled; free assets first; twin sticks | §2–§5, Q2–Q8  |
