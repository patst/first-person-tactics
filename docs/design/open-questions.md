# Open Questions

Undecided design questions, each with options and a recommendation. When the product owner answers one, it moves to "Resolved" and the answer goes into the [GDD](game-design.md) as [Decided].

## Open questions

| #   | Question                                                         | Options                                                                                                             | Recommendation                                |
| --- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Q9  | Does focus mode start by itself when you are shot at or spotted? | (a) only by hand; (b) automatically at the first shot at you; (c) automatically, with a setting                     | (b): a fight never starts with a cheap death  |
| Q10 | Does looking around cost world time in focus?                    | (a) free; (b) a little (turning fast counts as moving)                                                              | (a) for M0; revisit after playtests           |
| Q11 | How does shooting work?                                          | (a) hit chance like the old game; (b) physical aim with spread and recoil; (c) physical aim, focus mode steadies it | (c): skill and planning both count            |
| Q12 | How do wounds work?                                              | (a) one health bar; (b) body parts, bleeding, bandages (old game); (c) (b) plus limping / shaking aim               | (c): being one person counts (pillar 2)       |
| Q13 | What do enemies know?                                            | (a) always know where you are; (b) sight and hearing, they search where they last heard you                         | (b): sneaking is half the game                |
| Q14 | What is a mission?                                               | (a) clear the area; (b) reach and get out (objective + extraction); (c) both, per mission                           | (c), starting with (b)                        |
| Q15 | Saving                                                           | (a) no saves inside a mission; (b) checkpoints; (c) save anywhere                                                   | (b)                                           |
| Q16 | First realistic test location                                    | (a) countryside farm; (b) small town street; (c) industrial yard                                                    | (c): concrete and containers are easy to scan |

## Resolved

| #   | Question                            | Answer                                                                          | Date       |
| --- | ----------------------------------- | ------------------------------------------------------------------------------- | ---------- |
| Q1  | How should time flow?               | A combination of "time moves when you move" and "real time with tactical pause" | 2026-12-24 |
| Q1b | How do the two combine?             | Real time + focus mode, limited by a meter                                      | 2026-12-24 |
| Q2  | How does the soldier move?          | Free movement                                                                   | 2026-12-24 |
| Q3  | Alone or with squad mates?          | Solo for now                                                                    | 2026-12-24 |
| Q4  | Realism vs. devices                 | Desktop near-photoreal, phones scaled down                                      | 2026-12-24 |
| Q5  | Setting and era                     | Modern / near present                                                           | 2026-12-24 |
| Q6  | Where do the assets come from?      | Free / CC0 first                                                                | 2026-12-24 |
| Q7  | What happens to the isometric game? | A separate new repository; CI/CD, docs and deployment copied over               | 2026-12-24 |
| Q8  | Touch controls                      | Twin sticks + tap actions                                                       | 2026-12-24 |
