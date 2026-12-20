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
The first run downloads Electron. Open http://localhost:3000/item: it connects to the helper on its
own and shows "Helper connected". With Path of Exile 2 focused, hover an item and press
**Alt+Shift+D**: the item's breakdown replaces the one on the page, without a reload and without
bringing the browser forward. The helper sends one
Ctrl+Alt+C per press, only when the game is focused, and puts your clipboard back. Each step is
logged in the helper's terminal.

The helper has no window of its own apart from Settings, opened from the tray icon: the hotkey, the
app address and the local port (default 47321; if you change it, open `/item?helperPort=NUMBER`).

The address in the browser must match the helper's app address exactly (`localhost` and
`127.0.0.1` count as different).

Copy `.env.example` to `.env` and fill in values (never commit `.env`).

## Layout
- `apps/web` Next.js app
- `apps/helper` desktop helper (Electron)
- `packages/engine` calculation engine
- `packages/items` item-text parser (try it at `/item`)
- `packages/data` versioned game data
- `docs/` brief, stack, screens
