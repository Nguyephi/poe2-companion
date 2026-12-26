# @poe2/data

Game data for one patch at a time, as typed TypeScript.

- `data/<patch>/base-items.json`: equippable base items (class, requirements, base stats such as
  weapon damage, critical chance and attack time, armour values), trimmed from the source.
- `data/<patch>/mods.json`: local mods only (stat ids starting `local_`, rollable prefixes and suffixes), with
  a text template per line and the item tags each rolls on. `isLocalLine(line, itemClass)` tells a
  weapon's own lines from global ones. Weapon classes only so far; a unique's own lines are not in it.
- `data/<patch>/passive-tree.json`: the passive tree from GGG's own export (nodes with position, stat text, links and kind; classes with ascendancies), about 1 MB. Import it as `@poe2/data/passive-tree` (`passiveTree`, `passiveNode`, `passiveNeighbours`) so other code does not carry it. Node ids are the ones PoB2 builds list. It also holds each node's icon name, curved links, what another class gets from a node (`overrides`) and what must be allocated first (`unlock`). `pnpm data:tree <patch>` rebuilds this file alone and downloads the export's pictures to `apps/web/public/tree-art/`. Two things differ from PoB2's tree: its quest-reward bonus nodes are not in the export, and some ascendancies have no name yet (`name: null`). Nodes flagged `blighted` (Delirium anoint notables and Sinister sockets) have no links and cannot be allocated from the tree; `hideLinks` marks nodes whose links the game does not draw. Dropped for now: multiple-choice options and the free-allocate flag. Bounds are worked out from the nodes, because the export's own are slightly too small.
- `data/<patch>/manifest.json`: where each file came from, when, and its sha256.
- `pnpm data:update <patch>` fetches the source again (needs network) and rewrites `data/<patch>/`.
  The raw download goes to `raw/<patch>/`, which is git-ignored.

## Source and attribution
The passive tree comes from GGG's official export, https://github.com/grindinggear/poe2-skilltree-export (tag `1.0.0`). Base items and mods come from the RePoE fork's PoE2 export (https://repoe-fork.github.io/poe2/, code at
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
