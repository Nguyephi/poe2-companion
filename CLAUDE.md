# POE2 Companion

Web companion for Path of Exile 2: loot advisor, passive tree analysis, and a database of scored builds. Full brief in `docs/brief.md`, stack in `docs/stack.md`, screens in `docs/screens.md`.

## Core principle
All numbers come from game data and the deterministic engine. The AI (Claude API) only interprets user prompts into tags and filters. Never let the AI invent stats, mods, or ratings.

## Stack
- pnpm workspaces monorepo, Node >= 22
- `apps/web`: Next.js 16, React 19, TypeScript, Tailwind 4
- `apps/helper`: Windows desktop helper (Electron, TypeScript, electron-vite, uiohook-napi)
- `packages/engine` (`@poe2/engine`): pure TypeScript calculation functions, tested with Vitest
- `packages/items` (`@poe2/items`): pure TypeScript parser for copied item text
- `packages/data` (`@poe2/data`): versioned game-data snapshot per patch (generated; raw dumps are git-ignored)
- Planned: Supabase (Postgres, sessions), GGG OAuth, Claude API (server routes only), Vercel

## Commands (run from the repo root)
- Install: `pnpm install`
- Dev server: `pnpm dev` (http://localhost:3000)
- Desktop helper: `pnpm helper:dev` (needs the web app running)
- Test: `pnpm test`
- Lint: `pnpm lint`
- Typecheck: `pnpm typecheck`
- Format: `pnpm format` (check only: `pnpm format:check`)
- Build: `pnpm build`
- Passive tree data and pictures: `pnpm data:tree <patch>` (from GGG's official export)
- Our own art (`apps/web/public/art`): `node art/render-art.mjs [name...]` in `apps/web`; change the script, never the pictures

## Folder structure
- `apps/web/src/app`: Next.js app router pages and API routes
- `apps/helper/src`: `main/` (hotkeys, capture, windows), `preload/`, `renderer/` (settings window)
- `packages/engine/src`: engine code; tests sit next to code as `*.test.ts`
- `packages/items`: parser in `src/`, real item copies for tests in `fixtures/`
- `packages/data/src`: data package entry point and generated JSON
- `docs/`: brief, stack, screens, roadmap

## Conventions
- TypeScript strict mode. No `any` without a comment explaining why.
- The engine is pure: no network, no randomness, no clock, no AI calls. Same inputs, same outputs.
- File names: kebab-case. React components: PascalCase. Types and interfaces: PascalCase.
- Conventional Commits: `feat:`, `fix:`, `chore:`, `docs:`, `test:`, `refactor:`.

## Workflow rules
- Never commit directly to `main`. One branch per feature or fix: `feat/<name>`, `fix/<name>`, `docs/<name>`.
- Open a pull request for every branch. CI and a code review must pass before merging.
- GitHub ruleset `protect-main` enforces this: `main` needs a PR and a passing `checks` CI job, and blocks force pushes and deletion, with no bypass. It does not enforce review. Renaming the CI job means updating the ruleset.
- Every feature and bug fix ships with tests. A bug fix starts with a failing test that reproduces it.
- Run tests, lint, and typecheck before saying work is done.
- Ask before adding a dependency.
- Never commit secrets. `.env` is git-ignored; only `.env.example` (placeholder names) is tracked.
- Extra care and review for anything touching auth, user data, or the GGG OAuth flow.

## Testing policy
- Unit tests for logic; component tests (React Testing Library) for UI.
- Later: a Playwright test for each critical flow.
- A bug fix starts with a failing test that reproduces it.
- Done means tests, lint and typecheck pass.
- Review pull requests against `docs/review-checklist.md`.

## Models
- **Opus:** engine design (`packages/engine`), desktop helper security code (keystroke, clipboard, WebSocket), and reviews.
- **Sonnet:** routine features, tests, UI and docs.
- **Haiku:** tiny edits.
- Project agents in `.claude/agents/`: `reviewer` and `engine-architect` (both Opus).

## Locking in verified features
- When the user says a feature works as intended, use the `lock-in-tests` skill.
- Do not change source code to fit a test. If a test disagrees with behaviour the user confirmed, fix the test or ask.

## Merging
Claude Code may merge a pull request only when ALL of these are true:
- CI is green (tests, lint, typecheck). If CI does not exist yet, do not merge; leave it for the user.
- A review pass has been run (the `review-changes` skill, ideally in a fresh session) and no high-severity findings remain unresolved.
- The PR does not touch: auth or the GGG OAuth flow, user data handling, the engine's formulas (`packages/engine`), or the database schema. These are merged by the user only.
- The user has said in this session that the agent may merge this PR, or the PR was assigned to the agent for review and the user has granted merge rights for it.

How to merge: `gh pr merge <number> --squash --delete-branch`, then `git switch main` and `git pull`. Report the merged commit. Never use `--admin` or force-push, never bypass branch protection, and never merge a PR you are unsure about; ask the user instead.

## Domain notes
- GGG's PoE2 API is limited: characters (with equipped items), profile, leagues, ladder (top 1,000), currency exchange. There are no PoE2 stash endpoints.
- The only official data export is the passive and atlas trees. Stats, mods, gems, and monsters come from datamined exports.
- GGG art: only the pictures in GGG's official tree export, on the tree page, plus its class portraits faintly behind the other pages (`apps/web/public/tree-art`; the user's choice, 2026-12-26). No other GGG art, logos or fonts.
- Proven builds are seeded from shared PoB2 codes and in-game `.build` files, plus engine-found builds. Do not use poe.ninja's builds/character endpoints (internal, not for third-party use); its economy API is fine. Do not copy third-party guide content. Every build is re-scored by our own engine.
- Plan and task list: `docs/roadmap.md` and `TODO.md`.
- Desktop helper (`apps/helper`) rule: one game action per keypress, clipboard, `Client.txt` and PoB2's Builds folder only (read-only, `.xml` files only, never anything else in PoB2's folders), plus writing `.build` and `.filter` files the game is designed to read. Never read game memory, inject, automate play, or modify game files. Captured items reach the browser through a WebSocket bound to 127.0.0.1 that accepts only the companion app's Origin. The helper has no overlay: its only window is Settings, opened from the tray.
- GGG OAuth registration is currently closed; do not build features that depend on it yet.
- Respect GGG's API policies and rate limits. Identify the app with a proper User-Agent.
- Next.js 16 has breaking changes from older versions. Check `node_modules/next/dist/docs/` before writing Next.js code (see `apps/web/AGENTS.md`).

## Keeping this file useful
Update this file whenever Claude repeats a mistake or a convention changes.
