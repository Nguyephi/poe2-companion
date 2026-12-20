/**
 * Compares a captured item with an equipped one, from their own text only: nothing is calculated
 * about the character. Pure.
 */
import type { ParsedItem } from "@poe2/items";

const ONE_HANDED = ["Weapon 1", "Weapon 2"];
const TWO_HANDED = ["Weapon 1"];
const OFF_HAND = ["Weapon 2"];

/**
 * The game's "Item Class" to the PoB slots to compare with. Written by hand until base item data
 * can supply it; a class that is not listed is not compared.
 */
const SLOTS = new Map<string, string[]>([
  ["Helmets", ["Helmet"]],
  ["Body Armours", ["Body Armour"]],
  ["Gloves", ["Gloves"]],
  ["Boots", ["Boots"]],
  ["Amulets", ["Amulet"]],
  ["Belts", ["Belt"]],
  ["Rings", ["Ring 1", "Ring 2"]],
  ["Claws", ONE_HANDED],
  ["Daggers", ONE_HANDED],
  ["Wands", ONE_HANDED],
  ["Sceptres", ONE_HANDED],
  ["Spears", ONE_HANDED],
  ["Flails", ONE_HANDED],
  ["One Hand Swords", ONE_HANDED],
  ["One Hand Axes", ONE_HANDED],
  ["One Hand Maces", ONE_HANDED],
  ["Bows", TWO_HANDED],
  ["Crossbows", TWO_HANDED],
  ["Staves", TWO_HANDED],
  ["Quarterstaves", TWO_HANDED],
  ["Two Hand Swords", TWO_HANDED],
  ["Two Hand Axes", TWO_HANDED],
  ["Two Hand Maces", TWO_HANDED],
  ["Shields", OFF_HAND],
  ["Bucklers", OFF_HAND],
  ["Foci", OFF_HAND],
  ["Quivers", OFF_HAND],
  // PoB keeps the life flask in the first slot and the mana flask in the second.
  ["Life Flasks", ["Flask 1"]],
  ["Mana Flasks", ["Flask 2"]],
  ["Charms", ["Charm 1", "Charm 2", "Charm 3"]],
]);

export const slotsFor = (itemClass: string | null): string[] => SLOTS.get(itemClass ?? "") ?? [];

/**
 * Every modifier line. "Bonded:" rune lines are left out: PoB lists them, and the game's copy of
 * the same item does not.
 */
const modLines = (item: ParsedItem) =>
  [
    ...item.runes,
    ...item.enchants,
    ...[...item.implicits, ...item.explicits].flatMap((mod) => mod.lines),
  ]
    .map((line) => line.text)
    .filter((text) => !text.startsWith("Bonded: "));

/** By name, base type and modifier values: the game and PoB write the same item differently. */
export function isSameItem(a: ParsedItem, b: ParsedItem): boolean {
  // An unidentified item hides what would tell it apart.
  if (a.unidentified || b.unidentified) return false;
  if (a.name !== b.name || a.baseType !== b.baseType) return false;
  const lines = modLines(a).sort();
  if (JSON.stringify(lines) !== JSON.stringify(modLines(b).sort())) return false;
  // Without modifiers, white items of one base differ only in these.
  return lines.length > 0 || (a.quality === b.quality && a.itemLevel === b.itemLevel);
}

export interface Change {
  /** The line as it reads on the new item. */
  text: string;
  /** The equipped line, given when there are several numbers, to show which one moved. */
  was?: string;
  /** New minus equipped, for each number in the line. */
  deltas: number[];
}

export interface Difference {
  gained: string[];
  lost: string[];
  changed: Change[];
}

// A sign straight after a digit is a hyphen, as in "1-10".
const NUMBER = /((?:(?<!\d)[+-])?\d+(?:\.\d+)?)/;
const round = (value: number) => Math.round(value * 100) / 100;

interface Stat {
  /** Text around the numbers. */
  parts: string[];
  plus: boolean[];
  values: number[];
}

/** Lines that differ only in their numbers are one stat, and their numbers add up. */
function stats(item: ParsedItem): Map<string, Stat> {
  const found = new Map<string, Stat>();
  for (const line of modLines(item)) {
    const pieces = line.split(new RegExp(NUMBER, "g"));
    const parts = pieces.filter((_, index) => index % 2 === 0);
    const numbers = pieces.filter((_, index) => index % 2 === 1);
    const key = parts.join("#");
    const known = found.get(key);
    if (known) {
      known.values = known.values.map((value, i) => round(value + Number(numbers[i])));
    } else {
      const plus = numbers.map((n) => n.startsWith("+"));
      found.set(key, { parts, plus, values: numbers.map(Number) });
    }
  }
  return found;
}

const write = ({ parts, plus, values }: Stat) =>
  parts.reduce((line, part, i) => {
    const value = values[i - 1] ?? 0;
    return `${line}${plus[i - 1] && value >= 0 ? "+" : ""}${value}${part}`;
  });

const DEFENCES = ["Armour", "Evasion Rating", "Energy Shield"];

export function statDifference(incoming: ParsedItem, equipped: ParsedItem): Difference {
  const difference: Difference = { gained: [], lost: [], changed: [] };

  for (const name of DEFENCES) {
    const [now, before] = [incoming, equipped].map((item) =>
      item.properties.find((property) => property.name === name)?.value.replace(/,/g, ""),
    );
    if (now === undefined || before === undefined) continue;
    const delta = round(Number(now) - Number(before));
    const shown = incoming.properties.find((property) => property.name === name)?.value;
    if (delta) difference.changed.push({ text: `${name}: ${shown}`, deltas: [delta] });
  }
  // Its modifiers are hidden, not absent, so none is gained or lost.
  if (incoming.unidentified) return difference;

  const before = stats(equipped);
  const after = stats(incoming);
  for (const [key, stat] of after) {
    const old = before.get(key);
    if (!old) difference.gained.push(write(stat));
    else {
      const deltas = stat.values.map((value, i) => round(value - (old.values[i] ?? 0)));
      if (!deltas.some(Boolean)) continue;
      const was = deltas.length > 1 ? { was: write(old) } : {};
      difference.changed.push({ text: write(stat), ...was, deltas });
    }
  }
  for (const [key, stat] of before) if (!after.has(key)) difference.lost.push(write(stat));

  return difference;
}
