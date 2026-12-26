# TODO

One task = one branch = one PR. Branch names in brackets. Mark done with `[x]`. Details in `docs/roadmap.md`.

## M0. Quality foundation (Phase 5)
- [x] ESLint + Prettier for the whole workspace, strict TS everywhere `[chore/lint-format]`
- [x] Vitest + React Testing Library in `apps/web`, one sample component test; `test`/`typecheck` scripts in every package `[chore/web-tests]`
- [x] GitHub Actions CI: install, lint, typecheck, test on push and PR `[chore/ci]`
- [x] Branch protection on `main` requiring CI (ruleset `protect-main`)
- [x] `docs/review-checklist.md` `[docs/review-checklist]`
- [ ] Deploy scaffold to Vercel, add non-affiliation notice in the footer `[chore/deploy]`

## M1. Data pipeline
- [x] `packages/data`: base items (class, requirements, weapon damage, crit, attack time, armour) for patch 1.0.0.5.3, typed loader, `pnpm data:update <patch>` `[feat/data-base-items]`
- [ ] `packages/data`: fetch GGG tree `data.json` at tag `1.0.0` and RePoE PoE2 `*.min.json`, write to `data/1.0/` with manifest (sources, sha256) `[feat/data-fetch]`
- [ ] zod schemas for tree, mods, base_items, stat_translations, skill_gems; validation step fails on mismatch `[feat/data-validate]`
- [ ] Typed loaders (`loadTree(patch)`, `loadMods(patch)` …) and generated types `[feat/data-loaders]`
- [ ] `pnpm data:update <patch>` script and docs in CLAUDE.md `[feat/data-update-script]`

- [x] Mod data (RePoE `mods`) in `packages/data`, so local lines can be told from global ones (needed for weapon stats) `[feat/data-mods]`
- [x] Passive tree data (GGG export, trimmed) in `packages/data`, `@poe2/data/passive-tree` `[feat/data-passive-tree]`
- [x] Tree viewer with a game-style search filter on `/tree` `[feat/tree-viewer]`
- [ ] Allocate and deallocate nodes, path to a node
- [ ] Engine core (stat parser, ModDB) for live stat numbers
- [ ] Prompt box: what you want from the build, highlighted path to spend points (server-side Claude, tags only)
- [x] Weapon stats: `weaponStats(item, base)` in `packages/engine`, golden test against the in-game Victory Impaler and Carrion Stinger copies; the user merges `[feat/weapon-stats]`
- [x] Equipped items get their class from base data; weapon lines (physical, elemental, crit, attacks per second) in the comparison; Talismans slot `[feat/compare-weapon-stats]`
- [ ] PoB2 sync: the helper reads the newest saved build from PoB2's Builds folder (read-only) and the Home card follows it `[feat/pob2-sync]`
- [x] Equipped Gear page (`/character`), weapon lines on its weapon tooltips `[feat/equipped-gear-page]`

## M3a. Item text parser (parallel with M1)
- [x] Collect user item samples as fixtures in `packages/items/fixtures/` `[test/item-fixtures]`
- [x] Parse Ctrl+C text: class, rarity, name, base, properties, requirements, sockets, ilvl, runes, implicits, explicits, corrupted `[feat/item-parser]` (not yet verified against a real Ctrl+C sample)
- [x] Parse Ctrl+Alt+C extras: prefix/suffix, tier, roll ranges `[feat/item-parser-advanced]`

## M3b. Desktop helper (parallel with M1)
- [x] Scaffold `apps/helper` (Electron + TypeScript), tray icon, settings (hotkey; game path comes with `Client.txt`) `[feat/helper-scaffold]`
- [x] Global hotkey: one Ctrl+Alt+C to the game window, read clipboard, restore it, emit item `[feat/helper-capture]`
- [x] Browser gets captured items over a local WebSocket (the overlay window was built, then removed) `[feat/helper-overlay]`
- [x] One hotkey (Ctrl+D by default, configurable); `/item` auto-connects with backoff and a status line, no paste box or connect checkbox; lock-in tests for the hotkey, keystroke, clipboard restore, origin check and loopback bind `[fix/helper-remove-overlay]`
- [ ] Gear capture mode: file hovered equipped items by slot `[feat/helper-gear-capture]`
- [ ] Tail `Client.txt` for zone, level and death events `[feat/helper-client-log]`
- [ ] Windows installer build `[chore/helper-installer]`

## M3d. Keyword tooltips (needs M1 and the UI shell)
- [ ] Find and validate the glossary source in the data pipeline (ask before adding a new source) `[feat/data-glossary]`
- [ ] Shared `<Keyword>` tooltip component with tests, including keyboard focus `[feat/keyword-tooltip]`
- [ ] Auto-link known keywords in item breakdowns and later pages `[feat/keyword-linking]`

## M2. Engine core (Opus-tier design and review)
- [ ] Engine types and ModDB (`BASE`, `INC`, `MORE`, `FLAG`, `OVERRIDE`, tags, conditions) `[feat/engine-moddb]`
- [ ] Stat-text to mods parser using `stat_translations` `[feat/engine-stat-parser]`
- [x] PoB2 build code import (decode, read XML: tree, items, skills) `[feat/pob-import]`
- [ ] Defence slice: life, ES, armour, evasion, resists, eHP `[feat/engine-defence]`
- [ ] Offence slice: hit damage, crit, attack/cast speed, DPS for one skill `[feat/engine-offence]`
- [ ] Golden tests: 3 PoB2 builds match within tolerance `[test/engine-golden]`

## M3. Loot advisor
- [ ] Equipped gear from helper gear capture, with PoB2 code or paste as fallback `[feat/advisor-gear-input]`
- [ ] Compare item vs equipped slot (stat and DPS/eHP deltas) `[feat/advisor-compare]`
- [ ] Verdict rules: equip, crafting base, sell, salvage, disenchant (rules in versioned data) `[feat/advisor-verdict]`
- [ ] Potential estimate from open affixes and tiers `[feat/advisor-potential]`
- [ ] poe.ninja pricing server route with caching and User-Agent `[feat/pricing-route]`
- [ ] Loot appraisal page `[feat/advisor-ui]`

## UI shell
- [x] Theme, header navigation, Home, Loot appraisal at `/loot` (`/item` redirects), Helper page, "coming soon" pages `[feat/ui-shell]`
- [x] One shared helper connection and capture list; last item in the header `[feat/ui-shell]`
- [x] Rename to Loot appraisal; Helper page moved into Settings (`/helper` redirects), Account section `[feat/appraisal-rename-settings]`
- [ ] Build view/editor page `[feat/ui-build-view]`

## Character and comparison (after `[feat/pob-import]`)
- [x] Home shows equipped gear and build from a PoB2 code or saved file `[feat/character-home]`
- [x] Loot appraisal: incoming item beside the equipped item in the same slot, with stat differences; engine-backed verdicts come later `[feat/appraisal-compare]`
- [x] Compare button: equipped item beside the new one, green/red/gray lines `[feat/compare-tooltip]`

## M3c. Loot filter generator
- [ ] Generate a `.filter` from the current build; write via helper or download `[feat/loot-filter]`

## M4. Tree viewer
- [ ] Canvas renderer with pan/zoom from tree export `[feat/tree-render]`
- [x] Allocate/deallocate by click, path finding to a node, undo, plan kept per planner tab `[feat/tree-allocation]` (point limits 123 + 8; not modelled: weapon sets, attribute choices; unconfirmed: paths through another class start are refused)
- [x] Live stat tally for the planned tree, from the nodes' own text (not gear, level or skills) `[feat/tree-stats]`
- [x] Optimizer: fill the tree to a point budget for a stat objective (123 main + 8 ascendancy default per community guides, editable) `[feat/tree-optimizer]`
- [ ] Tree page redesign: the game's look, comma search, locks, named tabs, character try-out, stats with gear `[feat/tree-page-redesign]` (PR #35, waiting for the user's check)
- [ ] Solved builds, tree-only ratings first: design session, then generator, then `/builds` (`docs/solved-builds.md`) `[feat/tree-builds]`
- [ ] Export the build as an in-game `.build` file (write via helper or download) `[feat/build-file-export]`

## M5. Build database
- [ ] Supabase project, schema and migrations (builds, tags, ratings, user_builds, data_versions) `[feat/db-schema]`
- [ ] Ingest script: PoB2 codes and `.build` files, re-score, tag, store `[feat/build-ingest]`
- [ ] Scoring and ratings layer (mobbing, bossing, survivability, CC/status) `[feat/engine-ratings]`
- [ ] Seed starter builds `[feat/build-seed]`

## M6. Prompt search and editing
- [ ] Prompt-to-tags server route (Claude API, structured output, no numbers) `[feat/prompt-tags]`
- [ ] Search page with ranked results and ratings `[feat/build-search]`
- [ ] Build viewer/editor with live recalculation and saved edits `[feat/build-editor]`

## M7. Engine-found builds and boss ratings
- [ ] Optimizer for node allocation per archetype `[feat/optimizer]`
- [ ] Boss profiles from monster data, per-boss ratings `[feat/boss-ratings]`

## M8. Accounts
- [ ] Apply for GGG OAuth when registration reopens (user)
- [ ] GGG OAuth sign-in and character import `[feat/ggg-oauth]`
