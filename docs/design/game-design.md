# Game Design Document

Source of truth for the rules. Status tags: **[Decided]** (by the product owner), **[Proposed]** (a suggestion, may change), **[Open]** (see [open-questions.md](open-questions.md)).
This game starts a new direction after the isometric squad game [patst/round-based-game](https://github.com/patst/round-based-game). Mechanics proven there (hit chance, body parts, bleeding, cover) may come over, but only through this document.

## 1. Vision

- [Decided] You play **one soldier**, your avatar, seen **in first person** in a **realistic 3D world** (Q7). Customizing the avatar comes later.
- [Decided] It runs in the browser on **desktop and phone** (§5).
- [Decided] Setting: **modern / near present**, with firearms and real-world places (Q5).

### 1.1 Pillars

1. **Tension, not reflexes.** Real time while you explore; a fight goes turn by turn, so you have time to think (§3.2).
2. **Being one person counts.** Sight, sound, cover and wounds are physical: what you see is what you know.
3. **Plays everywhere.** Every action works with touch alone, without hover or right-click.

## 2. Scope of the first versions

- [Decided] **Solo:** only your avatar, no squad mates for now (Q3). AI companions may come later.
- [Proposed] Short missions on a small map (about 100 × 100 m): get in, reach or clear an objective, get out.

## 3. Time

### 3.1 Simulation

- [Proposed] The simulation runs in fixed ticks of 1/60 s and is deterministic: the same start and the same inputs give the same result (ADR-0003). The renderer interpolates between ticks.

### 3.2 Combat turns

- [Decided] **Exploring is real time, combat is turns** (Q18, replaces focus mode from Q1b, Q9 and Q10). Combat feels clearly turn by turn: your turn, then the enemies' turn.
- [Decided] Combat **starts** when an enemy spots you (its "!" appears) or when you fire. It **ends** when no enemy is fighting any more: all are down, or all have lost you and gone searching. Then real time resumes (Q22).
- [Decided] **Your turn** (Q19, Q20): the world is frozen, and you have **2 actions**. Snap shot 1, Aimed shot 2, move up to 4 m 1, reload 1, bandage 2. Looking around is always free. The turn ends when both actions are used, or with **End turn**.
- [Decided] **Moving** (Q21): you walk as usual while the world stays frozen; a bar shows the metres left of the 4 m. The action is used once you have walked more than 0.5 m and stop, or when the 4 m run out. A second move uses the second action.
- [Decided] **Enemy turn** (Q19): every enemy in the fight takes one action, one after another: a shot, or a short run to cover. Each is shown with a label ("Guard 2 fires"). [Proposed] An enemy's slot lasts until its shot has landed, at most 1.2 s; enemies that are not fighting (patrolling, searching) move on during the whole enemy turn.
- [Proposed] Bleeding in combat costs 1 HP per bleeding wound at the end of each enemy turn (in real time: every 3 s, §4.4).
- [Proposed] If combat starts while you reload or bandage in real time, that action finishes at once, for free. Combat starts with your turn.
- [Decided] There is no Focus button and no meter any more (Q23).

## 4. The soldier

### 4.1 Movement

- [Decided] **Free movement** (Q2): walk, run and crouch freely; cover is wherever the geometry is. There is no tile grid.
- [Proposed] Speeds: walk 2.2 m/s, run 4.5 m/s, crouched 1.2 m/s. Eye height 1.65 m standing, 1.05 m crouched. The soldier is a circle of 0.3 m radius and slides along walls.
- [Proposed] Later: leaning around corners, going prone, vaulting low cover.

### 4.2 Controls

- [Decided] **Phone:** twin sticks plus tap actions (Q8). The left thumb is a move stick (it appears where the thumb lands), dragging on the right half looks around, and buttons crouch and fire. Tapping an enemy aims at it. (The focus button went with Q23.)
- [Proposed] **Desktop:** click to capture the mouse (pointer lock) and look; W A S D to move, Shift to run, C to crouch, E or Enter ends your turn in combat, Esc frees the mouse. A click on the enemy under the crosshair selects it, a second click fires; keys 1–5 choose Snap / Head / Torso / Arms / Legs, R reloads, B bandages.
- [Proposed] **Phone:** a short tap (under 0.3 s, under 12 px of travel) anywhere picks the enemy under the finger; a tap on empty ground clears the target. Buttons: Fire, Reload, Bandage, Crouch, and End turn in combat.
- [Proposed] A move stick pushed to its rim runs.

### 4.3 Shooting

- [Decided] **Hit chance like the old game** (Q11): a shot rolls against a hit chance, it does not fly where the crosshair points. [Proposed] The factors come over from round-based-game's combat rules: distance against the weapon's effective range, cover between shooter and target, stance, the body part aimed at, and Snap vs. Aimed. Every roll uses the seeded RNG in the state (ADR-0003).
- [Decided] **Taking a shot** (Q17): tap or click an enemy to pick it as your target. The choices (Snap / Aimed, body part, hit chance) appear in an **in-world overlay** around that enemy, not a separate panel, so the view stays immersive. Then fire.
- [Proposed] The overlay (built in M1): thin brackets around the target with its distance, and a column of five chips beside it: **Snap**, **Head**, **Torso**, **Arms**, **Legs**, each with its hit chance. A body-part chip means an Aimed shot at that part. The chosen chip is outlined; the Fire button at the right thumb shows its chance, or why the shot is blocked (no line of sight, out of range). Tappable markers on the figure itself were dropped for now: the parts are too small to hit with a thumb beyond a few metres.
- [Proposed] Hit chance (from the old game): 30 + marksmanship × 0.5 + weapon accuracy; Aimed +30; body part head −25, arms −15, legs −10; −2 per metre beyond the effective range (25 m), no shot beyond 80 m; target in half cover −20, full cover −40; crouched target −10; shooter moving −15; each arm wound −15 (two at most). Clamped to 5–95 %. A Snap shot lands on a random part: torso 60 %, legs 20 %, arms 12 %, head 8 %.
- [Proposed] Cover is physical: three points on the target (legs, torso, head) are tested against the shooter's eye. One blocked is half cover, two full cover, three means no line of sight.
- [Proposed] Damage: carbine 10–16, rifle 9–14, times the part (head 1.5, torso 1, arms and legs 0.75). A crit (5 %, head +10 %) does 1.5 times. Player 40 HP, enemies 30 HP.
- [Decided] In combat a Snap shot costs 1 of your 2 actions, an Aimed shot both (§3.2). [Proposed] In real time (before combat starts) a shot takes 0.25 s or 0.6 s, a reload 2 s and a bandage 3 s, and you can't walk while bandaging. In combat your actions happen at once. The chips show what a shot costs (● or ●●). Magazines hold 20; a reload uses a spare magazine (the player carries 3).

### 4.4 Wounds

- [Decided] **Body parts with effects** (Q12), for you and enemies: hits land on head, torso, arms or legs, can cause bleeding, and bandages stop it (as in the old game). Wounds also have effects you feel.
- [Proposed] Each leg wound slows you by 15 % (45 % at most); each arm wound lowers your hit chance by 15 (two count); bleeding darkens the screen edges, and a hit flashes red. Every hit adds one bleeding wound (a crit two, three at most); each bleeding wound costs 1 HP every 3 s in real time, and 1 HP per enemy turn in combat (§3.2). A bandage (the player carries 2) stops all bleeding. At 0 HP a fighter is down.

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

See [docs/milestones/](../milestones/). M0 is the grey-box test yard; M1 the first fight; combat turns replaced focus mode after M1.

## 9. Decision log

| Date       | Decision                                                                                                       | Where         |
| ---------- | -------------------------------------------------------------------------------------------------------------- | ------------- |
| 2026-12-24 | New direction: one soldier in first person in a realistic 3D world, in a new repository                        | §1, Q7        |
| 2026-12-24 | Real time with a focus mode (the world moves only when you move), limited by a meter                           | §3.2, Q1, Q1b |
| 2026-12-24 | Free movement; solo; modern setting; desktop near-photoreal with phones scaled; free assets first; twin sticks | §2–§5, Q2–Q8  |
| 2026-12-24 | Combat goes turn by turn (2 actions, then each enemy acts once); focus mode and its meter removed              | §3.2, Q18–Q23 |
| 2026-12-24 | M1 as built: shot chips instead of markers on the figure; enemy numbers; checkpoint in the browser             | §4.3–§4c      |
