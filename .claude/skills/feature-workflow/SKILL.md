---
name: feature-workflow
description: Use when starting, finishing, or shipping any feature, bug fix, or docs change in this repo. Enforces branch-per-change, tests-first, review, and PR rules.
---

# Feature workflow

Follow these steps for every change. Never commit directly to `main`.

## Start
1. Confirm the working tree is clean (`git status`). If not, ask the user what to do with the changes.
2. `git switch main` and `git pull`.
3. Create a branch from `main`: `feat/<short-name>`, `fix/<short-name>`, `docs/<short-name>`, or `chore/<short-name>`. Use kebab-case.

## Build
4. Write or update tests first (or alongside). A bug fix starts with a failing test that reproduces it.
5. Implement in small, reviewable commits using Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
6. Ask before adding any dependency.
7. Never commit secrets. Do not stage `.env`. Check `git status` before every commit.

## Verify
8. From the repo root run `pnpm test`, `pnpm lint`, and `pnpm typecheck`. Fix failures. Do not declare the work done until all pass.
9. Run the app (`pnpm dev`) for any UI change and check it works.

## Review and ship
10. Show the user the diff against `main` (`git diff main...HEAD --stat`, then the details).
11. Run the `review-changes` skill if available, or review the diff as a strict reviewer, and address findings.
12. Push the branch with `git push -u origin <branch>`.
13. Open a pull request with `gh pr create`. The description covers what changed, why, how it was tested, and anything risky.
14. Stop. Do not merge unless the "Merging" section of CLAUDE.md allows it. By default the user merges after CI and review pass.

## Merging (only when allowed)
Merge only if CI is green, a review pass found no unresolved high-severity issues, the PR does not touch auth/OAuth, user data, engine formulas or the database schema, and the user has granted merge rights for this PR. Use `gh pr merge <number> --squash --delete-branch`, then `git switch main` and `git pull`. Never use `--admin`, never force-push, never bypass branch protection. If unsure, ask the user.

## Extra care
Anything touching auth, the GGG OAuth flow, user data, or the engine's formulas needs a closer review and more tests. Say so in the PR.
