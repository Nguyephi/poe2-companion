# Solved builds (the flagship feature)

List a few stats, get the closest **solved build**: a 123-point passive tree the engine made and rated. No AI is involved in making or rating them. Each new patch: new tree data in, run one command, new builds out.

Status: reviewed and revised on 2026-12-26 (ranking, exact solve, keystones, points, ratings, and no Builds page). Nothing is built yet.

## Decided by the user (2026-12-26)
- **Tree stats only** in the first version, and every rating says so. Skills and gear come later, with the engine core.
- **About 4,000 builds**, not 1,000, so that every pair of stat groups has a build. "Measured" shows what that does and does not cover.
- **A build belongs to a start, not an ascendancy.** The 10 classes that have ascendancies use six starts: Witch/Sorceress, Ranger/Huntress, Duelist/Mercenary, Shadow/Monk, Warrior, Druid. The 8 ascendancy points are left open for the player.
- **Four ratings:** Damage, Defence, Speed and area, Crowd control. Bossing and mobbing wait for skills and gear, because on tree stats alone they rank builds almost the same.
- **No Builds page.** Builds are found, opened and changed on the passive tree page. `/builds` leads there.
- Later, an admin button runs it. That needs accounts, so until then it is a command run by hand.

## How it works

**Stat groups.** 35 groups, each a list of stat lines that belong together ("Fire damage" = increased fire and elemental damage, fire penetration, extra fire damage). Lines with a condition, drawbacks and lines about someone else are left out, as the Fill presets do. A group the tree cannot raise is dropped: this patch has almost no plain critical hit chance, for example.

**Share of the best.** For each group, the engine first finds the most any start can reach with all 123 points in it. A build's share is its own value divided by that. This makes 19% life and 900% ignite comparable. It is the best the search found, not a proven best.

**Goals.** Per start, 695 goals, 4,170 in all. Groups in a goal are weighed by share, so none wins just by having big numbers.
- 100 themes: 25 ways to deal damage or control (melee, projectile crit, poison, minions...) with each of 4 defences (life and resistances, energy shield and mana, evasion and deflection, armour and block).
- 595 pairs: every two stat groups together.

**Ratings, 0 to 100.** They compare builds within one patch only.

| Rating | Formula |
| --- | --- |
| Damage | The build's best damage style out of 16 (such as cold + critical damage + cast speed): the average share of its groups, divided by the best any build has **in that style** |
| Defence | The same, over the 4 defences above |
| Speed and area | Average share of movement speed, area, and the better of attack or cast speed, scaled so the top build is 100 |
| Crowd control | The highest share among freeze, stun, slow and shock, scaled the same way |

Each rating is labelled "Passive tree only. Skills and gear not counted" and opens to show the shares behind it.

**Damage always names its style** ("Companion damage 100"), because 100 means "all this tree offers that style", not "more damage than the others". The tree has so little for companions and totems that nearly every such build gets all of it: 291 of the 434 builds above 90 were those two. So builds sorted by Damage are listed one style at a time in turn, and the list can be narrowed to a style. Two styles are never ranked against each other on tree stats alone.

**Finding a build, on the tree page.** The "Fill the tree for me" section under the map becomes "Find a build". It takes stats separated by commas, like the tree search, and:
- stat groups: each term is matched to groups. If none fits, the page says that instead of guessing.
- keystones, by name.
- **Keep my locked nodes**: on when the open tab has any.
- **Points to spend**: the character's own number on the character's tab, else 123.
- the class: the open tab's, or any.

**Solved for exactly these comes first.** It runs by itself, in the browser, and is the top result. One solve weighs the listed stats the same, which can leave one out. So it solves up to 8 times, each time giving more weight to the stats that came out low, and keeps the tree with the best score. Named keystones and locked nodes are pinned, so they are always in it. That takes about half a second for one class, about 3 seconds for all six starts; the saved builds show meanwhile.

**Then the closest saved builds.** The score, here and in the exact solve, is **halfway between the average share and the lowest share** of the listed groups, so a build cannot hide a missing stat behind two strong ones. Ties go to the build id. Every result shows the share for each stat, and says plainly when it has none of one: "No freeze". Saved builds are 123-point trees, so they are left out when keystones or locked nodes are asked for, unless they have them, and are marked "at 123 points" when fewer were asked for.

**Fewer points.** Asking for 28 points solves a 28-point tree. With few points not every stat can be reached: the page says which are missing instead of calling it a match.

**What to take first.** An opened 123-point build has a "first N points" slider. The order comes from taking the finished tree apart, least useful branch first, and reading that backwards, so every step is a connected tree. It is a guide, not the best tree at each level, and says so; "solve for N points" is one click away.

**Storage.** Generated files per patch in `packages/data/data/<patch>/`, no database: an index (goal, ratings, group values for each class) and the trees. Compressed, the trial's were about 0.12 MB and 0.65 MB. The tree page loads nothing of this until the section is opened, then the index first and the trees when a build is opened. A build's id is its start and goal, so it stays the same across patches.

**A new patch.** `pnpm data:tree <patch>`, then the new `pnpm data:builds <patch>`. The command stops with a message if a stat group no longer matches any line, and lists common stat lines no group covers, so renamed stats are noticed. The same input always gives the same files.

## Measured (patch 1.0.0.5.3, Ryzen 7 9700X, throwaway prototype)
- One 123-point tree: 65 ms at search effort 4 (the default), 100 ms at 8, 200 ms at 16. Effort 16 scored no better than 8 on four test goals, so the run uses 8.
- 7,950 trees took under 3 minutes in 10 processes. The full run needs about 4,400, so expect 2 minutes or less.
- 4,166 of the 4,170 trees are different.
- Classes that share a start get 92 to 100% the same tree for the same goal; different starts about 50%.
- 7 of 259 ascendancy notables have a stat line the groups can score.

**The ranking.** How often the top saved build has almost none (under 3%) of a listed stat, own start, 3-stat lists: 70% when ranked by the average on 360 player-like lists, 27% by average and lowest together. The earlier "94% as good" used the average, so it hid this.

30 player-like lists of each length, 123 points, own start:

| Stats listed | Top saved build misses one, by average | by average + lowest | Solved once misses one | Solved 8 times misses one | Saved build v solved once, new score |
| --- | --- | --- | --- | --- | --- |
| 2 | 3% | 0% | 3% | 3% | 100% |
| 3 | 70% | 7% | 3% | 0% | 77% |
| 4 | 67% | 57% | 20% | 7% | 76% |
| 5 | 93% | 77% | 10% | 7% | 68% |
| 6 | 100% | 93% | 47% | 17% | 81% |

"Solved 8 times" was measured on another set of 30 lists. So saved builds answer lists of one or two stats well, and longer ones only roughly: that is why the exact solve comes first. 8 solves took 0.4 to 0.6 s.

**Keystones.** Saved builds hold only 1 of the 38. Pinning each keystone from each of the six starts always worked, and kept 97% of the other stats typically, 92% in the worst tenth.

**Fewer points.** With 28 points, 8 solves still missed a stat in 20% of 2-stat lists and 47% of 3-stat lists.

**What to take first**, against the best tree solved for that many points: 69% at 28 points (worst 39%), 87% at 60, 96% at 90.

## Known limits
- The groups read about a third of the tree's stat lines (1,933 of 5,602). Conditional lines such as "while Shapeshifted" are shown in a build's stats but not rated.
- Companion and totem damage can hardly be told apart on tree stats: nearly all such builds reach the most there is.
- Keystones are not judged: their text is mechanics, not stats. They are only there when asked for, and their drawbacks are shown but not weighed.
- Lists of 5 or more stats, or few points, often cannot have everything. The page says what is missing.
- 123 points is the figure community guides give for level 100, not from game data.
- Left out: nodes that need unlocking first (such as the Oracle's Unseen Path), jewels, weapon sets, attribute choices, and Marauder and Templar, which have no ascendancies in the data.

## PRs, in order
Starts once #33, #34 and #35 are merged. PRs 1 and 2 touch the engine: **merged by the user only**.

1. `feat/stat-groups` (engine): the 35 groups, a build's value per group, share of the best, and the score (average and lowest). Moves the page's "which nodes may be used" rule somewhere both can use. Tests on real tree lines.
2. `feat/solved-builds-engine` (engine): the goals, the ratings with their styles, solving one start, the repeated exact solve with pins and points, and the "take first" order. Tests on small trees with known answers, including a list where one solve leaves a stat out.
3. `feat/find-a-build` (web): "Find a build" on the tree page with the exact solve only: stats, keystones, locked nodes, points. Useful before any saved build exists.
4. `feat/solved-builds-data` (data): `pnpm data:builds`, run across CPU cores, and its generated files. No new dependency planned. CI checks that every stored tree is connected, allowed and within 123 points, and that a few re-solve to the same tree; it does not redo the full run.
5. `feat/saved-builds` (web): the closest saved builds under the exact one, ratings, the style filter, opening one as a tab with the searched stats highlighted, compared with your own tree, and the "first N points" slider.

Reused as they are: `searchNodes` and `termsOf` for the stat box and highlights, `optimizeTree` (its `pinned` for locks and keystones), `tally`, `compareTallies`, `gearLines`, planner tabs and locks.
