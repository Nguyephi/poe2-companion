# Project status

Last updated: 2026-12-26. Read with `CLAUDE.md`, `docs/roadmap.md` and `TODO.md`. This file holds decisions made in planning chats that aren't written down elsewhere.

## Tree page: start here
- Merged to `main`: tree data, viewer and allocation (PRs #30-#32).
- Open, green, **merged by the user only** (engine): #33 stat tally (now based on `main`), then #34 optimizer.
- Open: #35 tree page redesign, stacked on #34. It holds the current page. Work on `feat/tree-page-redesign`.
- Stacked merges: squash-merge without `--delete-branch`, retarget the next PR to `main`, merge `main` into its branch.
- The page today, built to the user's plan of 2026-12-26, approved on 2026-12-26:
  - Straight into the tree: no title, one slim header row, only the search above the map, stats on the right. "Fill the tree" is a closed section under the map.
  - Drawn with GGG's own pictures from the official tree export: portrait, frames, icons, curved links. Other pages still use none of GGG's art.
  - Search takes several stats separated by commas (any of them matches), rings the matches and dims the rest. Enter goes to the next match, Shift+Enter back. Node text is in the hover box only.
  - My character is the first tab and can be tried out with up to 123 + 8 points; the imported character never changes. "Save as a new tab" keeps the result.
  - New tabs ask for a name first. Double-click or F2 renames.
  - Lock: hover a node and press L, or right-click. It gets a glowing red ring, seen from afar, with a small padlock on its edge (the user: noticeable, not big). Neither a locked node nor its only way to the start can be removed (the user's rule, 2026-12-26); once a second way is allocated, the first can go. Fill keeps locked nodes. Works in every tab.
  - Stats: "Tree only" or "With gear", one choice for all tabs.
- Fixed with it: some nodes give another class different stats (18 of the sample Shadow's 34 did), and the page showed the wrong ones; nodes only one ascendancy unlocks (197 for the Oracle) were shown to everyone; paths could cut through mastery icons.
- Branch `feat/builds-drawer` (on top of #35): "Your builds" opens a drawer with every build, favourites first, then by season and class. At most 6 have a tab; closing a tab keeps the build, deleting is in the drawer.
- Branch `feat/gear-look` (on top of the drawer): Equipped gear laid out like the game's inventory, with our own drawings per kind of item (`gear-art.tsx`) and stone ornaments (`ornaments.tsx`: statue, plaque, rule, arcade). No GGG art. Bigger class and ascendancy menus on the tree, and "Plan another class" on the character tab.
- Branch `feat/stat-sources` (on top of the look): pointing at a stat in the panel rings the nodes it comes from in gold and all others with it in green, and lists the gear that gives it with all its lines; a click keeps it lit and moves the map there. Biggest stats first, situational ones tucked away.
- Branch `feat/gothic-art` (on top of the stats): the user wants the art direction to follow the game (realistic gothic). Statues, gear, wall tiles and arches are rendered by our own script, `apps/web/art/render-art.mjs`, into `apps/web/public/art` (400 kB); no GGG art. Menu order is the user's (2026-12-26), Passive tree is now Build Planner, and Home has a PoB2 guide with PoB2's own button names (read from its source on 2026-12-26).
- Branch `feat/class-backdrop` (on top of the art): the class open in the planner stands faintly behind every other page (`class-backdrop.tsx`, `lib/backdrop.ts`); Settings locks one class or turns it off. The user asked for the pictures from the middle of the tree, which are GGG's: CLAUDE.md still says tree page only, so the user has to confirm the change of rule before this merges.
- Branch `feat/stat-locks` (on top of that): the panel is called Stats, with "Tree only" and "With gear". A right-click (or L, or a click, which also moves the map) locks a stat's highlight; up to 6 at once, each in its own colour.
- Next: solved builds on this page, see `docs/solved-builds.md`. The Builds page is gone (the user's wish, 2026-12-26); `/builds` leads to the tree.
- Known limits: switching away from the Oracle, editing and switching back loses ordinary nodes reached only through ones the Unseen Path unlocks (Undo restores them); the try-out on My character is kept per class, so importing another character of the same class shows the same changes on it; Fill uses the nodes an Oracle's Unseen Path unlocks only when that node is locked; green/red follow the sign, not whether it is good; weapon sets, jewels and attribute choices are not modelled; gear lines that change only the item itself, bonded lines, flasks and charms are left out of the totals; removing the unlocker of a locked branch that is already cut off also removes its other nodes (Undo restores them); going back to #35 alone with more than 6 builds drops the extras; switching tabs resets search and map position; two browser windows with the same build open can overwrite each other's nodes; no pinch zoom on touch; Abyssal Lich has no nodes in the data.
- The data is patch 1.0.0.5.3. RePoE has moved on to 1.0.1.2.2 (seen 2026-12-26), so `data:update` can no longer rebuild 1.0.0.5.3; `data:tree` can.

## Where we are
- Phases 0-5 done: plan, repo (private, GitHub), CLAUDE.md, roadmap, lint/format, tests, CI.
- Done and merged: item parser (`packages/items`, PR #6), legal footer (PR #5).
- Done and merged: desktop helper (PR #7).
- Done and merged: overlay removal and a simpler `/item` (PR #8, commit `7d837a0`), tested in game on 2026-12-20. There is no overlay, one configurable hotkey (then Alt+Shift+D, then Ctrl+D, now F8 by default), and `/item` auto-connects to the helper.
- Done and merged: UI shell (PRs #13-#15): theme, header, Home, Loot appraisal at `/loot` (`/item` redirects), Desktop helper section in Settings (`/helper` redirects), "coming soon" pages, one shared helper connection, last 10 items kept for the tab, in-game look from our own CSS. The Build view/editor page is still to come.
- Done and merged: PoB2 build code import (PR #16, `[feat/pob-import]`).
- Done: My character card on Home (PR #17, `[feat/character-home]`) and comparison on the Loot appraisal (PR #18, PR #19): a Compare button shows the equipped item beside the new one. Shared stats are green (better than the other item) or red (worse) with the difference, read from each card's own side, other stats gray. Better or worse comes from a small hand-written table until the engine knows.
- Done and merged: base item data in `packages/data` (PR #20): 1,858 equippable bases for patch 1.0.0.5.3 (class in the game's names, requirements, weapon damage, critical chance, attack time, armour), typed loader (`baseItem`, `baseItemVariants`, `itemClassOf`), `pnpm data:update <patch>`.
- Done and merged: comparison colours read from each card's own side (PR #21). All of the above is on `main`; no PR is open.
- Not yet tried in game by the user: the hotkey (F8) on a ring (Compare button, green/red/gray) and on the worn helmet (should say Equipped).
- Branch protection on `main`: optional (GitHub free plan may not enforce it on private repos).
- Hosting: not deployed. Vercel asked for payment; deferred. Work locally with `pnpm dev`.

## Desktop helper, intended behaviour
- One hotkey: **F8** by default (configurable; Ctrl+D was the default until 2026-12-20 but D is a movement key, so it moved the character out of the stash). Settings files from before version 3 that hold Alt+D or Ctrl+D move to F8; any other saved hotkey is kept. Hover an item in game (inventory, stash, vendor, ground), press it.
- The helper sends exactly one Ctrl+Alt+C to the game, reads the clipboard, restores the user's clipboard, parses the item, and pushes it over a local WebSocket (127.0.0.1 only, origin-checked).
- The browser tab already open at `/loot` updates in place: the captured item's breakdown replaces the shown one, and it joins a "Recent items" list (last 10). No reload, no focus change. No paste box.
- **No overlay window, ever.** The user explicitly does not want any window popping up over the game. The only helper window is settings, opened from the tray.
- `/loot` connects to the helper on load with no user action (127.0.0.1 only), retries quietly with backoff (3 s doubling to 30 s), and shows "Helper connected" or "Helper not running. Start it from the tray".
- Settings versions: a file still holding its own version's default (v1 Alt+D, v2 Ctrl+D) moves to F8 on load; a hotkey chosen by the user is kept.
- Each capture logs its steps to the helper terminal for debugging.
- Testing tip: quit the old helper from the tray (and end leftover Electron processes) before restarting `pnpm helper:dev`.

## Decisions (not in roadmap yet)
- **GGG OAuth:** registration closed ("unable to process new applications"). The flow is OAuth 2.1 with PKCE; a public client (the helper) could log in without a server once we have a client ID. Scope `account:characters` covers equipped gear and inventory. PoE2 stash is not served by the API at all. Revisit when registration reopens.
- **Do not** use POESESSID, poe.ninja internal endpoints, reuse PoB2's or Savecraft's credentials, read game memory, watch the screen, or automate input.
- **Savecraft** supports PoE2 but has no public API for other apps. No pivot. A Claude connector (MCP) for our app stays a later idea.
- **Hotkeys:** less is more. Only one hotkey, for checking an item. No "equip" hotkey.
- **Equipped gear refresh:** "Sync from Path of Building 2". User imports their character in PoB2 (official OAuth), saves; the helper watches PoB2's saved-builds folder (read-only) and pushes all equipped gear, jewels, tree and skills to the app. Paste-a-PoB2-code fallback. Plus a one-click "I equipped this" button on captured items, and auto-recognising already-equipped items.
- **Pages styled like PoE2:** Equipped Gear (character panel), Inventory (grid), Stash (tabs), named as in game. One "Refresh" button for the whole character. Built on a plug-in data-source layer so an OAuth source can be added later. Today: equipped gear refreshes from PoB2; Inventory and Stash show "Needs a GGG account connection" until OAuth exists. Items checked with the hotkey show in a "Recently checked" list on the loot page, not as stash.
- **Helper also writes** (later): in-game `.build` file to `Documents\My Games\Path of Exile 2\BuildPlanner`, and a build-tuned `.filter` loot filter.

## Follow-up
- F8 is now the default (no modifier, so the copy keystroke no longer releases a held Ctrl). A held F8 can still fire twice until the no-repeat flag is solved (below).
- Low-severity clipboard issues from the final PR #10 review (not fixed):
  - If restoring the clipboard fails and the text-only fallback fails too, the helper's marker text is left on the clipboard.
  - If a full restore fails while the clipboard held an image or files, the fallback empties it.
  - Something copied while the clipboard is being saved gets replaced by the older contents.
  - If writing back the user's own copy fails, the item text is left on the clipboard.
- No-repeat hotkey (MOD_NOREPEAT) would fix held-key double fire and allow F8 as a default.
- Merged in PR #10 (commit `4e63da0`, tested in game on 2026-12-20: Ctrl+D default, an item already on the clipboard loads, quick presses over several items all update `/item`):
  - The four low-severity helper issues from the PR #8 review are fixed.
  - Hotkey latency: events closer than 280 ms count as one held key, and deliberate presses further apart always capture. A press during a capture runs right after it (the wait is not cut short, so a slow game copy is still cleaned up). There is one focus check (run alongside the clipboard save), the clipboard is polled every 5 ms for the first 250 ms, and every capture log line shows `[+N ms]` since the press.
  - An item whose text is already on the clipboard is captured. When the clipboard holds item text, the helper writes a marker first, and any other text is the change. Other clipboards are left untouched unless something new arrives.
  - Default hotkey was Ctrl+D (now F8, see above). It is registered system-wide while the helper runs, so another program loses that key even when the game is not focused.
  - `/item` has no beep or alert checkbox. Recent items are de-duplicated by `itemFingerprint` (from `@poe2/items`).
- To check in game, with the new timing logs:
  - How long the game's copy takes.
  - **Open decision:** a held hotkey can still fire twice. Electron registers it without Windows' no-repeat flag, and a timing rule alone cannot tell a deliberate press from the first auto-repeat when the Windows repeat delay is long, for example the 500 ms default. With modifier hotkeys, the helper's own Shift, Alt and Ctrl key-ups should stop the repeats from matching (suspected, unverified).
  - Whether a held hotkey types its letter into the game after the copy, for the same reason.

## Next, in order
1. PoB2 sync and the Equipped Gear page (`/character`, PR `feat/equipped-gear-page`, stacked on `feat/pob2-sync`). PoB2 sync is built (PR `feat/pob2-sync`): the helper watches PoB2's Builds folder (read-only, newest `.xml`) and sends it over the socket; Home shows "Synced from PoB2". Weapon stats are done (PRs #23-#27). Unconfirmed formula guesses remain: quality, % increased crit, converted base with local % physical.
2. Passive tree planner (long term). Done: tree data (PR #30) and the viewer with search on `/tree` (PR `feat/tree-viewer`, stacked on #30). Allocating nodes (PR `feat/tree-allocation`, stacked on the viewer): click a node to allocate the path to it, click again to remove it and what it cuts off, undo/reset, plan saved per character and kept apart from it. Not modelled: point limits, weapon sets, attribute choices. Stats panel (PR `feat/tree-stats`): every stat line of the allocated nodes added up by stat, with the change against the character and a hover preview; tree only. Fill the tree (PR `feat/tree-optimizer`): pick a stat preset or your own weights and a point budget, the engine finds a connected tree (best found by search, not proven best); undo takes it back; nodes can be kept. Now: the tree page redesign (see the top of this file). Later: a searchable database of best-found builds. Engine core for stat numbers, then the "describe what you want" prompt box. Touch pinch-zoom is not done.
3. Inventory and Stash pages, shared Refresh, data-source layer, "I equipped this", auto-recognise equipped.
4. Rest of the data pipeline (M1): mods (needed to tell local from global lines), stat translations, passive tree, tiers. Base items are done.
5. Keyword tooltips (M3d)
6. Engine core (M2), Opus tier, single session.
7. Loot advisor verdicts, tree viewer, build DB, prompt search (see roadmap).

## Weapon stats plan
- **Why:** a PoB2 code carries no weapon Physical Damage, Critical Hit Chance or Attacks per Second (checked in the sample code: weapons have only mods, quality, sockets, runes). Armour pieces do carry one defence line. So an equipped weapon shows no such lines and the comparison cannot cover them. The base data also gives every equipped item its item class (PoB items have none), which fixes a wand being compared with a focus.
- **Data (done):** a Skinning Knife base has `physical_damage_min 8`, `physical_damage_max 21`, `critical_strike_chance 1400` (14.00%), `attack_time 588` ms (1.70 per second). Guarded Helm has armour 42, evasion 34.
- **Golden check:** the in-game Victory Impaler copy (`packages/items/fixtures/rare-dagger-victory-impaler-ctrl-alt-c.txt`) reads Physical 10-26, Critical 14.00%, Attacks per Second 1.84. From base 8-21 with +23% increased physical damage, and 1.70 with +8% attack speed, the numbers fit (8x1.23, 21x1.23, 1.70x1.08). The PoB Victory Impaler plus base data must reproduce them; same for the Carrion Stinger copy.
- **PR A `feat/weapon-stats`** (`packages/engine`, Opus, **the user merges it**, engine formulas): pure `weaponStats(item, base)`: physical = (base + local added physical) x (1 + local % increased physical + quality); elemental from local added damage and runes; attacks per second = base x (1 + local % increased attack speed); crit = base x (1 + local % increased crit chance). Which lines are local must come from mod data (RePoE `mods`, a second small data file via `data:update`), not guessed from text. Needs the `engine-architect` design first. If a name has several base variants (`baseItemVariants`), use the item's requirements or level to pick, or show nothing.
- **PR B `feat/compare-weapon-stats`** (`apps/web`): equipped items get their class from the base data (no more wand against focus; add a Talismans slot); show Physical Damage, Elemental Damage, Critical Hit Chance and Attacks per Second on equipped weapons, coloured like other stats; base armour, evasion and energy shield where the code lacks them. Import `@poe2/data` on the server side only: the snapshot is about 450 KB and would ship to the browser from a client component.

## Open decisions
- `@types/node` for `packages/data`: not added, so `scripts/update.mjs` is plain JavaScript. Ask before adding.
- `zod`: the roadmap mentions it; the data validator is hand-written. Ask before adding.
- Item class names are confirmed only for Daggers and Helmets (real item copies). Shields, Bucklers, Foci, Quivers, Charms and flasks follow the pattern and are guesses; more real copies in `samples/` would settle them.
- The data repo rule: base item stats (GGG data) are committed with attribution; the raw dump is not. Merging PR #20 was taken as the user's yes. GGG art: on 2026-12-26 the user chose to use the pictures from GGG's official tree export, on the tree page only (`apps/web/public/tree-art`). GGG publishes that export for tools but gives no explicit licence for the images, so keep the site non-commercial and the footer notice in place. No other GGG art, logos or fonts.
- Better-or-worse for comparison colours is a small hand-written table (increased mana cost, damage taken, attribute requirements are better when lower; other "reduced" lines are gray). With two equipped items (rings) the new card stays uncoloured. The engine replaces this later.

## How the user likes to work (learned this session)
- Plan mode first for a new feature: they send the goal, you explore read-only, ask about real choices, write a short plan, change nothing until approved.
- "Merge PR #N once CI is green" is standing permission for that PR only. Check CI on the newest commit (it restarts after every push), never merge on an earlier green.
- Their `pnpm dev` serves whatever branch is checked out. Before ending a turn, leave the checkout on the branch they are testing or on `main`, and say which. (A branch switch once made them see the old UI.)
- They test by hand before deciding; do not open or merge on your own.
- Colour is never the only signal (glyph plus a screen-reader word).

## Inputs still needed from the user
- More item samples in `samples/`: a plain Ctrl+C copy, a magic item, a unique, jewellery, a corrupted item.
- A PoB2 saved build file of their character (for PoB2 sync tests and engine golden tests).
- 3 PoB2 build codes for builds they know well.
