# POE2 Companion

Web companion for Path of Exile 2: loot advisor, passive tree analysis and a database of scored builds. See `docs/brief.md`.

## Setup
```
pnpm install
pnpm dev        # http://localhost:3000
pnpm test       # engine unit tests
```
## Desktop helper (Windows)
```
pnpm dev          # the web app, in one terminal
pnpm helper:dev   # the helper, in another
```
The first run downloads Electron. With Path of Exile 2 in windowed fullscreen, hover an item and
press **Alt+D** to capture it; **Alt+Shift+D** shows or hides the overlay. Change the hotkey and
address from the tray icon under **Settings**. The helper sends one Ctrl+Alt+C per press, only when
the game is focused, and puts your clipboard back.

Copy `.env.example` to `.env` and fill in values (never commit `.env`).

## Layout
- `apps/web` Next.js app
- `apps/helper` desktop helper (Electron)
- `packages/engine` calculation engine
- `packages/items` item-text parser (try it at `/item`)
- `packages/data` versioned game data
- `docs/` brief, stack, screens
