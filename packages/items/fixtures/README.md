# Item fixtures

One `.txt` file per item copy, used by the parser tests.

1. In game, hover an item and press Ctrl+C (or Ctrl+Alt+C for the detailed copy).
2. Paste into a new file in Notepad and save as UTF-8. Do not edit the text.
3. Name it so the type is clear, e.g. `rare-bow-ctrl-c.txt` and `rare-bow-ctrl-alt-c.txt`.

Aim for 5-10 items: weapon, armour, jewellery, a magic item, a rare, a unique; plus quality, runes and a corrupted item if you have them.

## Path of Building codes

`pob2-code-*.txt` holds a PoB2 build code exactly as exported (Path of Building 2: Import/Export Build, Generate). The tests decode it and compare its items with the in-game copies above.

The PoB2 code here was edited before committing, because this repo is public: it was decoded, the `lastCharacterHash` attribute and each item's `Unique ID:` line were removed, and it was re-encoded. Nothing else changed.
