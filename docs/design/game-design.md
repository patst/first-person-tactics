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
- [Proposed] Actions take world time: Snap shot 0.25 s, Aimed shot 0.6 s, reload 2 s, bandage 3 s. In focus, starting an action lets its whole duration pass at once, so the world moves on by exactly that much. You can't walk while bandaging. An action that was already under way when focus started (a reload begun in real time) keeps world time running until it is done.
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
- [Proposed] **Desktop:** click to capture the mouse (pointer lock) and look; W A S D to move, Shift to run, C to crouch, F for focus, Esc frees the mouse. A click on the enemy under the crosshair selects it, a second click fires; keys 1–5 choose Snap / Head / Torso / Arms / Legs, R reloads, B bandages.
- [Proposed] **Phone:** a short tap (under 0.3 s, under 12 px of travel) anywhere picks the enemy under the finger; a tap on empty ground clears the target. Buttons: Fire, Reload, Bandage, Crouch, Focus.
- [Proposed] A move stick pushed to its rim runs.

### 4.3 Shooting

- [Decided] **Hit chance like the old game** (Q11): a shot rolls against a hit chance, it does not fly where the crosshair points. [Proposed] The factors come over from round-based-game's combat rules: distance against the weapon's effective range, cover between shooter and target, stance, the body part aimed at, and Snap vs. Aimed. Every roll uses the seeded RNG in the state (ADR-0003).
- [Decided] **Taking a shot** (Q17): tap or click an enemy to pick it as your target. The choices (Snap / Aimed, body part, hit chance) appear in an **in-world overlay** around that enemy, not a separate panel, so the view stays immersive. Then fire.
- [Proposed] The overlay (built in M1): thin brackets around the target with its distance, and a column of five chips beside it: **Snap**, **Head**, **Torso**, **Arms**, **Legs**, each with its hit chance. A body-part chip means an Aimed shot at that part. The chosen chip is outlined; the Fire button at the right thumb shows its chance, or why the shot is blocked (no line of sight, out of range). Tappable markers on the figure itself were dropped for now: the parts are too small to hit with a thumb beyond a few metres.
- [Proposed] Hit chance (from the old game): 30 + marksmanship × 0.5 + weapon accuracy; Aimed +30; body part head −25, arms −15, legs −10; −2 per metre beyond the effective range (25 m), no shot beyond 80 m; target in half cover −20, full cover −40; crouched target −10; shooter moving −15; each arm wound −15 (two at most). Clamped to 5–95 %. A Snap shot lands on a random part: torso 60 %, legs 20 %, arms 12 %, head 8 %.
- [Proposed] Cover is physical: three points on the target (legs, torso, head) are tested against the shooter's eye. One blocked is half cover, two full cover, three means no line of sight.
- [Proposed] Damage: carbine 10–16, rifle 9–14, times the part (head 1.5, torso 1, arms and legs 0.75). A crit (5 %, head +10 %) does 1.5 times. Player 40 HP, enemies 30 HP.
- [Proposed] Without Action Points, shots cost time: a Snap shot lets 0.25 s of world time pass in focus, an Aimed shot 0.6 s. In real time, an Aimed shot takes that long to fire. Magazines hold 20; a reload uses a spare magazine (the player carries 3).

### 4.4 Wounds

- [Decided] **Body parts with effects** (Q12), for you and enemies: hits land on head, torso, arms or legs, can cause bleeding, and bandages stop it (as in the old game). Wounds also have effects you feel.
- [Proposed] Each leg wound slows you by 15 % (45 % at most); each arm wound lowers your hit chance by 15 (two count); bleeding darkens the screen edges, and a hit flashes red. Every hit adds one bleeding wound (a crit two, three at most); each bleeding wound costs 1 HP every 3 s of world time. A bandage (the player carries 2) stops all bleeding. At 0 HP a fighter is down.

## 4b. Enemies

- [Decided] **Sight and hearing, and they search** (Q13): enemies see you in a view cone and hear shots and running. Once alerted they go to where they last saw or heard you and search.
- [Proposed] Sight: a 110° cone up to 40 m (closer than 2 m they notice you whatever way they face), and a line to at least one of your body points. Seeing you fills an awareness meter: per second 1.6 × (1 − distance / 40) + 0.2, halved when you crouch, × 0.7 in half cover, × 0.4 in full cover; closer than 4 m at once. At 0.3 they get suspicious, at 1 they fight. Unseen, awareness drains 0.15 per second. Shadow does not count yet.
- [Proposed] Hearing: shots 60 m, running 10 m, walking 4 m, crouched walking silent. A shot heard sends them to search where it came from; footsteps make a patrolling enemy suspicious. Being shot at puts an enemy straight into a fight.
- [Proposed] States: **patrol** (walk the route, wait 2 s at each point; a guard keeps its post) → **suspicious** (turn to the noise for 3 s) → **search** (go to the last known spot, look around for 6 s, then back to patrol) → **fight**. In a fight an enemy looks for a spot behind a low crate (at most 1.2 m high, within 12 m) that gives it cover from you, preferring about 15 m from you; it thinks again every 4 s, and fires a Snap shot every 1.4 s while it sees you. When it loses sight of you it runs to where it saw you last and searches.
- [Proposed] Paths: A* on a 0.5 m grid with 0.4 m of clearance around obstacles, then shortened to straight legs. A navigation mesh can replace it when maps get bigger.

## 4c. Missions and saving

- [Decided] The first mission type is **reach and extract** (Q14): get to an objective and out at the extraction point; fighting is optional. "Clear the area" may come later.
- [Decided] **Checkpoints** (Q15): the game saves at the mission start and when the objective is reached; dying restarts at the last checkpoint.
- [Proposed] The checkpoint is kept in the browser (localStorage), so reloading the page resumes it; finishing the mission clears it. PR previews keep their own checkpoint (ADR-0006).
- [Proposed] The first mission (M1, grey box): an industrial yard of 40 × 40 m with three enemies: two patrols and a guard at the office building. The intel (a yellow case) lies by the building; the extraction is the green area behind your start.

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
| 2026-12-24 | M1 as built: shot chips instead of markers on the figure; enemy numbers; checkpoint in the browser             | §4.3–§4c      |
