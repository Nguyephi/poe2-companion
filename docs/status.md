# Project status

Last updated: 2026-12-20. Read with `CLAUDE.md`, `docs/roadmap.md` and `TODO.md`. This file holds decisions made in planning chats that aren't written down elsewhere.

## Where we are
- Phases 0-5 done: plan, repo (private, GitHub), CLAUDE.md, roadmap, lint/format, tests, CI.
- Done and merged: item parser (`packages/items`, PR #6), legal footer (PR #5).
- Done and merged: desktop helper (PR #7). That version still has an optional overlay and Alt+D.
- In progress: **overlay removal, the Alt+Shift+D hotkey, and a simpler `/item`** (`fix/helper-remove-overlay`, PR #8). `/item` has no paste box or connect checkbox; it auto-connects. Not merged. Tested in game by the user on 2026-12-20: works as intended.
- Branch protection on `main`: optional (GitHub free plan may not enforce it on private repos).
- Hosting: not deployed. Vercel asked for payment; deferred. Work locally with `pnpm dev`.

## Desktop helper, intended behaviour
- One hotkey: **Alt+Shift+D** (configurable). Hover an item in game (inventory, stash, vendor, ground), press it.
- The helper sends exactly one Ctrl+Alt+C to the game, reads the clipboard, restores the user's clipboard, parses the item, and pushes it over a local WebSocket (127.0.0.1 only, origin-checked).
- The browser tab already open at `/item` updates in place: the captured item's breakdown replaces the shown one, and it joins a "Recent items" list (last 10). No reload, no focus change. No paste box.
- **No overlay window, ever.** The user explicitly does not want any window popping up over the game. The only helper window is settings, opened from the tray.
- `/item` connects to the helper on load with no user action (127.0.0.1 only), retries quietly with backoff (3 s doubling to 30 s), and shows "Helper connected" or "Helper not running. Start it from the tray".
- Old settings files with the former default Alt+D are moved to Alt+Shift+D on load. No other hotkey exists.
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

## Next, in order
1. PR #8 passed the in-game test. Review it on the Opus tier (or the `reviewer` subagent), merge.
2. Model routing: `.claude/agents/reviewer.md` and `engine-architect.md` (Opus), Models section in CLAUDE.md. Optional global copy in `~/.claude/`.
3. UI shell: all pages styled as a dark-fantasy PoE2 companion (Cinzel headings, aged gold, rarity colours, no GGG art or fonts): Home, Loot advisor (`/loot`, `/item` redirects), Build search, Build view/editor, Passive tree, Helper, Settings.
4. PoB2 sync + Equipped Gear panel (`/character`).
5. Inventory and Stash pages, shared Refresh, data-source layer, "I equipped this", auto-recognise equipped.
6. Data pipeline (M1), can run in parallel in a git worktree.
7. Engine core (M2), Opus tier, single session.
8. Loot advisor verdicts, tree viewer, build DB, prompt search (see roadmap).

## Inputs still needed from the user
- More item samples in `samples/`: a plain Ctrl+C copy, a magic item, a unique, jewellery, a corrupted item.
- A PoB2 saved build file of their character (for PoB2 sync tests and engine golden tests).
- 3 PoB2 build codes for builds they know well.
