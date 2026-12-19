# Stack

| Layer | Choice |
|---|---|
| App | Next.js + TypeScript, Tailwind (`apps/web`) |
| Engine | `packages/engine`: pure TypeScript, shared by web app and offline jobs |
| Data | `packages/data`: versioned game-data snapshots per patch |
| Offline job | Node scripts that run the optimizer and write builds to the database |
| Database | Supabase Postgres (builds, tags, ratings, user edits), tag and full-text search |
| Auth | GGG OAuth (requires an approved GGG application), sessions in Supabase |
| AI | Claude API, server routes only, prompt-to-tags |
| Hosting | Vercel; offline jobs from a local machine or GitHub Actions |
| Testing | Vitest (heavy on the engine), React Testing Library, Playwright |
| Package manager | pnpm workspaces |

## Known risks
- GGG's PoE2 API is limited: characters, profile, leagues, ladder (top 1,000), currency exchange. No PoE2 stash endpoints.
- No official game-data export except the passive and atlas trees; everything else is datamined.
- GGG OAuth application registration needs approval.
