/**
 * The stat lines equipped gear gives the character, for adding to the tree's. A line that changes
 * only the item itself ("20% increased Physical Damage" on a dagger) is not a stat of the character
 * and is left out, as the game counts it. Nothing here calculates: lines are kept or left out.
 */
import type { PobEquippedItem } from "@poe2/items";

/** Lines that change the weapon they are on. Checked against the game's mod data by a test. */
export const ON_WEAPONS = [
  "#% increased Explicit Elemental Damage Modifier magnitudes",
  "Grants # Life per Enemy Hit",
  "Leeches #% of Physical Damage as Life",
  "Leeches #% of Physical Damage as Mana",
  "Adds # to # Physical Damage",
  "Adds # to # Fire Damage",
  "Adds # to # Cold Damage",
  "Adds # to # Lightning Damage",
  "+#% to Critical Damage Bonus",
  "+# to Accuracy Rating",
  "#% increased Attack Speed",
  "#% increased Critical Hit Chance",
  "#% increased Physical Damage",
  "#% increased Spirit",
  "Causes #% increased Stun Buildup",
  "#% reduced Attribute Requirements",
];
/** Lines that change the armour piece, shield or focus they are on. */
export const ON_ARMOUR = [
  "+# to Armour",
  "+# to Evasion Rating",
  "+# to maximum Energy Shield",
  "#% increased Armour",
  "#% increased Evasion Rating",
  "#% increased Energy Shield",
  "#% increased Armour and Evasion",
  "#% increased Armour and Energy Shield",
  "#% increased Evasion and Energy Shield",
  "#% increased Armour, Evasion and Energy Shield",
  "#% increased Block chance",
  "#% reduced Attribute Requirements",
];

const weapon = new Set([
  ...ON_WEAPONS,
  ...ON_ARMOUR,
  // Not on a mod that rolls, but on runes and uniques, and it reads the same.
  "Adds # to # Chaos Damage",
]);
const armour = new Set(ON_ARMOUR);
const none: ReadonlySet<string> = new Set();

/** The slots counted, and which lines there change only the item. Spare weapon sets are not worn. */
const SLOTS: Record<string, ReadonlySet<string>> = {
  "Weapon 1": weapon,
  "Weapon 2": weapon,
  Helmet: armour,
  "Body Armour": armour,
  Gloves: armour,
  Boots: armour,
  Amulet: none,
  "Ring 1": none,
  "Ring 2": none,
  "Ring 3": none,
  Belt: none,
};

const template = (line: string) => line.trim().replace(/\d+(?:\.\d+)?/g, "#");

export interface GearLines {
  lines: string[];
  /** How many lines were left out because they change only the item, or work only at times. */
  left: number;
}

/** The lines that count, each with the item it is on. */
export function gearEntries(equipped: readonly PobEquippedItem[]): {
  counted: { entry: PobEquippedItem; text: string }[];
  left: number;
} {
  const counted: { entry: PobEquippedItem; text: string }[] = [];
  let left = 0;
  for (const entry of equipped) {
    const { slot, item } = entry;
    const own = SLOTS[slot];
    if (!own || item.unidentified) continue;
    // A quiver sits in a weapon slot, but what it says is about the character. A magic one has its
    // base only within its name.
    const local = /quiver/i.test(item.baseType ?? item.name ?? "") ? none : own;
    const all = [
      ...item.enchants,
      ...item.runes,
      ...[...item.implicits, ...item.explicits].flatMap((mod) => mod.lines),
    ];
    for (const { text } of all) {
      // "Bonded" lines need a passive that this does not know of.
      if (local.has(template(text)) || /^Bonded:/.test(text)) left++;
      else counted.push({ entry, text });
    }
  }
  return { counted, left };
}

export function gearLines(equipped: readonly PobEquippedItem[]): GearLines {
  const { counted, left } = gearEntries(equipped);
  return { lines: counted.map(({ text }) => text), left };
}
