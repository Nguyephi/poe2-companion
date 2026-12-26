# Solved builds (the flagship feature)

The user's plan from 2026-12-26. Not started: it gets its own design session (Opus) once the tree page is approved. `/builds` stays on hold until then.

## What the user wants
- List a few stats and get the closest **solved build** from a database.
- An engine calculates up to about 1,000 solved builds per patch and rates each (bossing, mobbing, crowd control and so on).
- No AI is needed to make or rate them each season: new game data in, run the engine, new builds out.
- Later, an admin button fills the database. It needs accounts first (GGG OAuth is closed), so until then it is a command run by hand.
- Opening a build shows it on the tree, with the nodes that match what was searched highlighted, and the stats with or without the user's gear.
- Features should overlap and be reused.

## Decided
- The first version is rated on **tree stats only** and says so on every rating. Skills and gear come later, with the engine core.
- No numbers from an AI, ever. The later prompt box only turns words into stats and filters.

## What the tree page already gives it
| Piece | Reuse |
| --- | --- |
| `searchNodes`, `matchesQuery`, `termsOf` (`tree-search.ts`) | comma-separated stats, for nodes and for builds |
| Locks (`use-tree-plan.ts`) and the optimizer's `pinned` | "a build with this keystone in it" |
| `optimize` (`packages/engine`) | makes each build: class, ascendancy, weights and point budget in, tree out |
| `tally`, `compareTallies` (`packages/engine`) | the build's stat totals and the difference from the user's own |
| `gearLines` | the totals with the user's gear |
| Planner tabs, `addPlanner`, `savePlan` | open a build as a tab and change it |

## To settle in the design session
- Which objectives to run per class and ascendancy, so that 1,000 builds are different enough to be worth having.
- The formula for each rating, from tree stats alone, and how to show that it is a rough guide.
- What "closest" means for a list of stats: share of the best value found for each stat, all of them weighed the same, is a start.
- Where the builds live: a generated file per patch is enough for 1,000 trees and needs no database or account.
- How long a full run takes, and how it is repeated for a new patch.
