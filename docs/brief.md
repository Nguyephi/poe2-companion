# Project brief

**What it is:** a web companion for Path of Exile 2 that uses real game numbers to decide what to do with loot and to guide build planning. The AI interprets prompts; a deterministic engine does the math.

**Who it's for:** PoE2 players. Public app, sign-in through GGG OAuth.

## Core pieces
1. **Data pipeline.** Versioned game-data package per patch: official passive tree export plus datamined stats, mods, gems and monsters. A patch update means re-running the pipeline.
2. **Calc engine.** TypeScript pure functions that score any tree plus gear (damage, defenses, speed). Runs in the browser and on the server.
3. **Loot advisor.** Item text comes in from a paste (optional clipboard helper later). Compared against equipped gear from the characters API. Verdict: replace, keep as crafting base, sell, salvage or disenchant, plus an estimate of the item's potential with resources invested.
4. **Build database.** Seeded with proven builds from real characters (official ladder API, poe.ninja) re-scored by our engine, plus engine-found strong builds. Each entry stores tags, node set, gear plan and ratings (endgame, mobbing, bossing, CC, status, per-boss).
5. **Prompt to build.** Claude turns a prompt into tags and filters; the app searches the database; matching nodes are highlighted on the tree. Fantasy prompts map to the closest class and ascendancy.
6. **Editing is first-class.** A database result is a guideline. Users can change nodes and armor type; the engine recalculates live.

## Out of scope for v1
Native app or overlay, stash manager (no PoE2 stash API), auto-trading, AI-generated stats.

## Sourcing note
Proven builds come from character data, not copied guide content from third-party sites.

## Success criteria
- A pasted item gets a verdict with stat deltas computed from real game numbers.
- A prompt returns a ranked build with highlighted nodes and stored ratings.
- A patch update is a re-run of the pipeline and the offline build job.

## Build order
1. Monorepo, data pipeline, first engine slice
2. Loot advisor
3. Tree viewer and build database seeded from proven builds
4. Prompt search and editing
5. Engine-found builds and per-boss ratings
