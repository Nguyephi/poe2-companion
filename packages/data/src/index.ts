/**
 * @poe2/data — versioned game-data package, one snapshot per game patch.
 * `pnpm data:update <patch>` writes data/<patch>/ (see scripts/update.mjs). Raw downloads go in
 * ../raw (git-ignored). Data is © Grinding Gear Games; see README.md.
 */
import snapshot from "../data/1.0.0.5.3/base-items.json";
import modsSnapshot from "../data/1.0.0.5.3/mods.json";
import { validateBaseItems, type BaseItem } from "./base-items";
import { isLocalLine as isLocalLineIn, validateLocalMods } from "./mods";

export { lineTemplate, type LocalMod, type ModStat } from "./mods";
export { GAME_CLASSES, type BaseItem, type BaseProperties, type Range } from "./base-items";

/** The game patch the snapshot was taken from. */
export const DATA_VERSION = "1.0.0.5.3";

const BY_NAME = new Map<string, BaseItem[]>();
for (const item of validateBaseItems(snapshot))
  BY_NAME.set(item.name, [...(BY_NAME.get(item.name) ?? []), item]);

/** Every base item of that name: several when drop tiers share one ("Studded Boots"). */
export const baseItemVariants = (name: string): readonly BaseItem[] => BY_NAME.get(name) ?? [];

/**
 * A base item by its name (the "Skinning Knife" under a rare's own name). Undefined if we do not
 * know it, or if several different bases share the name: use baseItemVariants then.
 */
export const baseItem = (name: string): BaseItem | undefined => {
  const variants = BY_NAME.get(name);
  return variants?.length === 1 ? variants[0] : undefined;
};

/** The item class as the game's item copies write it ("Daggers"), if the name has just one. */
export const itemClassOf = (name: string): string | undefined => {
  const classes = new Set(BY_NAME.get(name)?.map((item) => item.itemClass));
  return classes.size === 1 ? [...classes][0] : undefined;
};

const LOCAL_MODS = validateLocalMods(modsSnapshot);

/** The rollable local mods of the snapshot (see mods.ts for what is and is not in it). */
export const localMods = LOCAL_MODS;

/**
 * True when an item's line, with its numbers filled in ("23% increased Physical Damage"), is a
 * local mod's line on that item class ("Daggers"): it changes the item itself, not the character.
 */
export const isLocalLine = (line: string, itemClass: string | null): boolean =>
  isLocalLineIn(LOCAL_MODS, line, itemClass);
