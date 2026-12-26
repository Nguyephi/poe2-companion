# Screens

- **Home:** how to check an item and shortcuts. A My character card imports a PoB2 code and shows class, main skill and equipped gear laid out like the game's equipment screen, with item tooltips (signing in to GGG waits for GGG OAuth).
- **Loot appraisal** (`/loot`; `/item` redirects there): captured item (from the helper hotkey), shown as a tooltip. Items arrive on any page; the header shows the last one. With an imported character, a Compare button shows the equipped item in the same slot beside it, with shared stats coloured green (better than the other item) or red (worse) with the difference, on each card from its own side, and other stats gray. Planned: engine-backed verdicts (equip, keep as base, sell, salvage).
- **Build search:** prompt box and tag filters, ranked results with ratings.
- **Build viewer/editor:** passive tree with highlighted nodes, gear and armor-type panel, live stat and rating panel.
- **Passive tree:** the full tree. A tab for your character (try out points on it) and named tabs for planning builds, with stats beside the tree, with or without your gear. Search several stats at once; lock nodes to keep them while you try other paths.
- **Settings** (`/helper` redirects here): Desktop helper (live connection status, how to run it, notes) and Account; later league and data version.

## Flow
Home -> Loot appraisal, or Build search -> Build viewer/editor.
