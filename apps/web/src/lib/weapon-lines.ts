/**
 * The weapon lines the game shows on a weapon (Physical Damage, Elemental Damage, Critical Hit
 * Chance, Attacks per Second) for an item whose text does not carry them, such as one from a PoB2
 * code. Server only: it reads the game data snapshot, which is too big for the browser. The numbers
 * come from the engine's `weaponStats`; nothing here calculates them.
 */
import { baseItem, isLocalLine, itemClassOf, weaponBase } from "@poe2/data";
import { weaponStats } from "@poe2/engine";
import type { ItemProperty } from "@poe2/items";

interface TextLine {
  text: string;
}

/** The parts of an item the calculation reads (a `ParsedItem` fits). */
export interface WeaponLinesInput {
  rarity: string | null;
  baseType: string | null;
  quality: number | null;
  implicits: { lines: TextLine[] }[];
  explicits: { lines: TextLine[] }[];
  runes: TextLine[];
  enchants: TextLine[];
  unidentified: boolean;
}

export interface WeaponLinesResult {
  /** The item class from the base data, as the game's item copies write it. */
  itemClass: string | null;
  /** The game's property lines, or none when the numbers cannot be trusted. */
  properties: ItemProperty[];
}

const range = (min: number, max: number) => `${min}-${max}`;
const line = (name: string, value: string): ItemProperty => ({ name, value, augmented: false });

export function weaponLines(item: WeaponLinesInput): WeaponLinesResult {
  const name = item.baseType ?? "";
  const itemClass = itemClassOf(name) ?? null;
  const none = { itemClass, properties: [] };

  // A unique's own lines are not in the mod data, and an unidentified item hides its modifiers:
  // either would give numbers that look right and are not.
  if (item.rarity === "Unique" || item.unidentified) return none;
  const base = weaponBase(name);
  if (!base || !baseItem(name) || itemClass === null) return none;

  const stats = weaponStats(item, base, (text) => isLocalLine(text, itemClass));
  if (!stats || stats.unverified || stats.unclassified.length > 0 || stats.unsupported.length > 0) {
    return none;
  }

  const properties: ItemProperty[] = [];
  if (stats.physical) {
    properties.push(line("Physical Damage", range(stats.physical.min, stats.physical.max)));
  }
  if (stats.elemental.length > 0) {
    const parts = stats.elemental.map((e) => `${range(e.min, e.max)} (${e.type})`);
    properties.push(line("Elemental Damage", parts.join(", ")));
  }
  if (stats.chaos) {
    properties.push(line("Chaos Damage", `${range(stats.chaos.min, stats.chaos.max)} (chaos)`));
  }
  properties.push(line("Critical Hit Chance", `${stats.criticalHitChance.toFixed(2)}%`));
  properties.push(line("Attacks per Second", stats.attacksPerSecond.toFixed(2)));
  return { itemClass, properties };
}
