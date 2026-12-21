/**
 * @poe2/data — versioned game-data package, one snapshot per game patch.
 * `pnpm data:update <patch>` writes data/<patch>/ (see scripts/update.mjs). Raw downloads go in
 * ../raw (git-ignored). Data is © Grinding Gear Games; see README.md.
 */
import snapshot from "../data/1.0.0.5.3/base-items.json";
import modsSnapshot from "../data/1.0.0.5.3/mods.json";
import { validateBaseItems, type BaseItem, type HiddenDamage } from "./base-items";
import { isLocalLine as isLocalLineIn, validateLocalMods } from "./mods";

export type { HiddenDamage } from "./base-items";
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

/** What `weaponStats` (@poe2/engine) takes for the item's base. Units as in the data. */
export interface WeaponBase {
  physicalMin: number;
  physicalMax: number;
  /** 1400 is 14.00%. */
  criticalHitChance: number;
  /** Milliseconds per attack. */
  attackTime: number;
  /** Hidden "25% of base damage is cold", by type. */
  baseDamageAs: HiddenDamage["asPercent"];
  /** Hidden added damage, by type. */
  addedBase: HiddenDamage["added"];
}

const asWeaponBase = (item: BaseItem): WeaponBase | undefined => {
  const { properties } = item;
  const [min, max, crit, time] = [
    properties.physical_damage_min,
    properties.physical_damage_max,
    properties.critical_strike_chance,
    properties.attack_time,
  ];
  if (
    typeof min !== "number" ||
    typeof max !== "number" ||
    typeof crit !== "number" ||
    typeof time !== "number"
  ) {
    return undefined;
  }
  return {
    physicalMin: min,
    physicalMax: max,
    criticalHitChance: crit,
    attackTime: time,
    // Copies, so a caller changing the result cannot change the snapshot.
    baseDamageAs: { ...item.hiddenDamage?.asPercent },
    addedBase: { ...item.hiddenDamage?.added },
  };
};

/**
 * A weapon base's numbers by name. Undefined when it is not a weapon, unknown, or when several
 * variants of the name differ (PoB items do not say which one), so nothing is guessed.
 */
export const weaponBase = (name: string): WeaponBase | undefined => {
  const bases = baseItemVariants(name).map(asWeaponBase);
  const [first, ...rest] = bases;
  if (!first) return undefined;
  const same = rest.every((other) => JSON.stringify(other) === JSON.stringify(first));
  return same ? first : undefined;
};
