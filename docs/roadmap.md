# Roadmap

Implementation plan for POE2 Companion. Read with `docs/brief.md` and `CLAUDE.md`. Research date: 2026-12-19 (PoE2 1.0 released 2026-12-11).

## What the research changed

| Finding | Effect on the plan |
|---|---|
| GGG is not accepting new OAuth app registrations | No "sign in and load my gear" yet. v1 captures items and equipped gear with the desktop helper's hotkey (see below). PoB2 code import stays as a fallback. GGG OAuth is a later milestone, applied for when registration reopens. |
| GGG characters API only returns the signed-in account's own characters; ladder is top 1,000 names only | Can't pull other players' gear from GGG. |
| poe.ninja builds/character endpoints are internal and not for third-party use | No scraping poe.ninja builds. The build DB is seeded from shared PoB2 codes and `.build` files, plus our own engine-found builds. |
| poe.ninja economy API is public and supported (currency, runes, essences, omens, uniques) | Prices come from here, through our own server route, with a descriptive User-Agent and caching. |
| Trade site API is undocumented for third parties | Rare items get a "search on trade" link, not an auto-price. |
| Path of Building PoE2 is MIT licensed (Lua) | We may port its calc logic to TypeScript with the MIT notice. Do not port its LGPL `base64.lua`. |
| GGG tree export has a `1.0.0` tag; RePoE fork covers PoE2 1.0 as JSON (MIT code, data © GGG) | The data pipeline starts from these two sources, pinned per patch. |
| `.build` files hold passives, skills and item slots but no rare item mods | `.build` can drive the tree and skills, not full DPS. PoB2 codes carry full items. |

Required everywhere: a "not affiliated with or endorsed by Grinding Gear Games" notice, attribution for GGG data, RePoE, PoB2 and Exiled Exchange 2, and a descriptive User-Agent on every outbound request.

## Architecture

```
packages/data     fetch + validate + version game data per patch  ->  data/<patch>/*.json + manifest
packages/engine   pure TS: ModDB, stat-text parser, calcs (offence, defence), scoring, ratings
packages/items    item-text parser (Ctrl+C / Ctrl+Alt+C), PoB2 code + .build import
apps/web          Next.js UI + server routes (pricing proxy, prompt-to-tags, DB queries)
apps/helper       Electron desktop helper: hotkey item capture, Client.txt reader, writes .build and .filter files
scripts/          offline jobs: ingest builds, re-score, optimizer (later)
Supabase          builds, tags, ratings, user edits
```

Engine rule: same inputs, same outputs. No network, clock, randomness or AI in `packages/engine`.

### Desktop helper and game files
PoE2 has no mod support, and modifying game files, reading game memory or automating play breaks GGG's terms and risks a ban. The helper only uses channels GGG allows: one action per keypress, the clipboard, the log file, and files the game is designed to read.

Game to app:
- **Hotkey capture:** the user hovers an item (inventory, stash, vendor or ground) and presses the hotkey. The helper sends one Ctrl+Alt+C to the game window, reads the clipboard (full mods, tiers, ranges), restores the previous clipboard, and sends the item to the app. Identified inventory items give the best result; unidentified items only get "worth identifying or not".
- **Gear capture mode:** the user hovers each equipped item once and presses the hotkey; the helper files it by slot. Redo only after gear changes.
- **`Client.txt`:** the helper tails the game log for zone changes, level-ups and deaths.

App to game:
- **`.build` export:** the app writes a build planner file to `Documents\My Games\Path of Exile 2\BuildPlanner`, so the game's own build planner shows the suggested passive nodes and skills in-game.
- **Loot filter export:** the app writes a `.filter` file tuned to the current build to `Documents\My Games\Path of Exile 2`, so useful drops stand out on the ground.

Helper to web app: captured items go over a local WebSocket to the page open in the browser (no overlay). The page connects on load with no user action and retries quietly while the helper is not running. There is no paste box: items come in through the helper.

### Engine design
- **Stat model:** a ModDB modelled on PoB2: every source (passive node, item mod, gem, config) becomes typed mods (`BASE`, `INC`, `MORE`, `FLAG`, `OVERRIDE`) with tags and conditions.
- **Stat-text parser:** turns lines like "+5 to Strength" or "12% increased Attack Speed" into mods, driven by RePoE `stat_translations`, with PoB2's `ModParser` as the reference.
- **Calcs:** port PoB2's `CalcSetup`, `CalcPerform`, `CalcOffence`, `CalcDefence` in slices, starting with hit damage, crit, speed, life, energy shield, armour, evasion and resists.
- **Correctness:** golden tests. Each test is a PoB2 build code plus the numbers PoB2 shows for it; our engine must match within a set tolerance.
- **Scoring and ratings:** a separate layer on top of calcs: clear speed (area, projectile count, movement), single target (sustained DPS), survivability (eHP, mitigation, recovery), CC/status. Formulas and weights live in versioned config so ratings can be recomputed after a patch.

### Data model (Supabase, draft)
- `data_versions`: patch, source tags, sha256s, created_at.
- `builds`: id, name, class, ascendancy, main_skill, source (`pob_code`, `build_file`, `engine`), source_ref, pob_code, passive_node_ids[], skills (json), gear_plan (json), data_version, created_at.
- `build_tags`: build_id, tag (e.g. `bossing`, `fast`, `cold`, `minion`, `dark-elf-fantasy`).
- `build_ratings`: build_id, data_version, category (`endgame`, `mobbing`, `bossing`, `cc`, `status`, `boss:<id>`), score, inputs (json).
- `user_builds`: id, base_build_id, owner (nullable until accounts exist), edits (json), created_at.

Ratings are tied to a `data_version`, so a patch triggers a re-score and old ratings stay comparable.

## Milestones

Each task in `TODO.md` is sized for one session and one PR.

**M0. Quality foundation (Phase 5).** ESLint and Prettier across the workspace, Vitest in `apps/web`, `test`/`lint`/`typecheck` scripts everywhere, GitHub Actions CI, branch protection on `main`, review checklist. Deploy the scaffold to Vercel early.

**M1. Data pipeline.** Fetch the GGG tree export and RePoE PoE2 JSON at pinned versions into `packages/data/data/<patch>/`, write a manifest with sha256s, validate with zod, generate TypeScript types, expose typed loaders. `pnpm data:update <patch>` re-runs it.

**M2. Engine core.** ModDB, stat-text parser, modifier math, a first offence and defence slice, golden tests against PoB2 for 3 starter builds.

**M3. Item parser and loot advisor.** Parse Ctrl+C and Ctrl+Alt+C text. Import equipped gear from a PoB2 code or helper gear capture. Compare a new item against the equipped slot with the engine. Verdict rules: equip, keep as crafting base, sell, salvage, disenchant. Potential estimate from open affixes and mod tiers. Prices from poe.ninja through a cached server route.

**M3b. Desktop helper.** Electron tray app for Windows: global hotkey capture (inventory and ground items), gear capture mode, `Client.txt` reader, captured items sent to the open browser tab, settings for hotkey and game path. Packaged installer.

**M3c. Loot filter generator.** Generate a `.filter` from the current build (bases, item classes, minimum tiers worth checking) and write it through the helper or offer it as a download.

**M3d. Keyword tooltips.** Hovering a game keyword anywhere in the app (or focusing it, for keyboard and touch) shows its in-game explanation in a small tooltip. Keywords are damage types (such as Cold and Lightning), attributes (such as Dexterity), ailments, buffs and similar terms.

- Definitions come only from game data in `packages/data`, never written from memory or copied from third-party guides.
- GGG is credited as for the other data.
- Unknown terms get no tooltip.
- During M1, investigate whether the RePoE PoE2 export or the other pinned sources include keyword or glossary text. Ask the user before adding any new source.
- Depends on M1 (data) and the UI shell (see `docs/status.md`).

**Character on Home and item comparison (planned).**

1. `[feat/pob-import]` (done): reads a PoB2 build code into tree, items and skills.
2. `[feat/character-home]` (done): Home shows your equipped gear and build from that import.
3. `[feat/appraisal-compare]` (done): the Loot appraisal shows an incoming item beside the equipped item in the same slot, with stat differences read from the two items' text.
4. Later: engine-backed verdicts (equip, keep as base, sell, salvage), which need the engine slices and are the M3 verdict rules.

A `.build` file holds no rare item mods, so gear comparison needs a PoB2 code or saved PoB2 file.

**M4. Passive tree viewer.** Render the tree from the export (canvas, pan and zoom), allocate and deallocate nodes, highlight a node set, show live stats from the engine. Export the build as an in-game `.build` file.

**M5. Build database.** Supabase schema and migrations. Ingest PoB2 codes and `.build` files, re-score with the engine, auto-tag, store ratings. Seed with a curated starter set.

**Solved builds.** The flagship: the engine finds and rates about 1,000 builds per patch, and users find the closest to the stats they list. Plan in `solved-builds.md`.

**M6. Prompt search and editing.** Claude turns a prompt into tags and filters (server route, structured output, never numbers). Search the DB, show ranked results with ratings, open in the tree viewer, let the user edit nodes and gear with live recalculation, save edits.

**M7. Engine-found builds and boss ratings.** Optimizer (searches node allocations for an archetype under the engine's score), boss profiles from datamined monster stats, per-boss ratings.

**M8. Accounts and live character sync.** GGG OAuth when registration reopens (apply early), import characters, Supabase sessions.

Later: clipboard helper for one-key item capture, Claude connector (MCP) like Savecraft.

## Order and parallel work

```
M0 ──┬─> M1 ──┬─> M2 ──┬─> M3 (advisor logic) ──> M3c (loot filter)
     │        │        └─> M4 ──> M5 ──> M6 ──> M7
     │        └─> M3d (keyword tooltips, also needs the UI shell)
     ├─> M3a (item text parser, no engine needed)
     └─> M3b (desktop helper, no engine needed)
```

Safe to run in parallel (separate branches and worktrees, no shared files):
- After M0: **M1 data pipeline**, **M3a item-text parser**, **M3b desktop helper**.
- After M2's types are merged: **M3 advisor**, **M4 tree viewer**, **M5 DB schema**.

Not parallel: the engine core (M2). One design, reviewed on the Opus tier.

## Risks

| Risk | Mitigation |
|---|---|
| GGG OAuth stays closed | v1 works without it (helper capture, PoB2 import). Apply as soon as it reopens. |
| Engine numbers drift from the game | Golden tests against PoB2; label results "estimated"; version everything by patch. |
| RePoE format changes or lags a patch | Pin versions, validate with zod, keep PoB2 data and later our own extraction (pathofexile-dat) as fallbacks. |
| Item text format differs from assumptions | Build the parser from real samples copied in game; keep samples as test fixtures. |
| Proven-build supply is thin without poe.ninja | Curate shared PoB2 codes, let users submit codes, add engine-found builds. |
| Patch day breaks everything | `pnpm data:update` plus re-score job; ratings tied to `data_version`. |
| Helper crosses GGG's rules | One game action per keypress, clipboard and log only, no memory reading, no automation, no game file edits. Document the rule in CLAUDE.md and review helper PRs on the Opus tier. |
| Licensing | MIT notices for PoB2 and Exiled Exchange 2 code; data credited to GGG; non-affiliation notice; review GGG developer terms before public launch. |

## Inputs needed from the user
- 5 to 10 real items copied in game with both Ctrl+C and Ctrl+Alt+C (a weapon, armour, jewellery, a magic and a rare, a unique), saved as text files.
- 3 PoB2 build codes for builds you know well (golden tests and seed data).
- Whether to apply for GGG OAuth when it reopens.
