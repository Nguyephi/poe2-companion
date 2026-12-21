# @poe2/data

Game data for one patch at a time, as typed TypeScript.

- `data/<patch>/base-items.json`: equippable base items (class, requirements, base stats such as
  weapon damage, critical chance and attack time, armour values), trimmed from the source.
- `data/<patch>/mods.json`: local mods only (stat ids starting `local_`, rollable prefixes and suffixes), with
  a text template per line and the item tags each rolls on. `isLocalLine(line, itemClass)` tells a
  weapon's own lines from global ones. Weapon classes only so far; a unique's own lines are not in it.
- `data/<patch>/manifest.json`: where each file came from, when, and its sha256.
- `pnpm data:update <patch>` fetches the source again (needs network) and rewrites `data/<patch>/`.
  The raw download goes to `raw/<patch>/`, which is git-ignored.

## Source and attribution
Base items come from the RePoE fork's PoE2 export (https://repoe-fork.github.io/poe2/, code at
https://github.com/repoe-fork/repoe-fork). The game data itself is © Grinding Gear Games. This
project is not affiliated with or endorsed by Grinding Gear Games. The update script identifies
itself with a descriptive User-Agent and fetches once per patch.

## Class names
The data calls a class "Dagger"; the game's item copies say "Daggers". `toGameClass` maps one to the
other. Only Daggers and Helmets are confirmed against real item copies; the other names follow
the same pattern and are the best known ones.

## Updating
`pnpm data:update <patch>` needs Node 22.18 or newer (the script imports TypeScript directly). It
refuses to replace an existing `data/<patch>/` without `--force`, and refuses when the source's own
version is not the patch you typed, because the source only serves its latest data. Names shared by
bases with different stats keep every variant: use `baseItemVariants`; `baseItem` returns nothing for
an ambiguous name rather than guessing.
