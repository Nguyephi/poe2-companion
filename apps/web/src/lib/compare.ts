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

// A sign straight after a digit is a hyphen, as in "1-10".
const NUMBER = /((?:(?<!\d)[+-])?\d+(?:\.\d+)?)/;
const round = (value: number) => Math.round(value * 100) / 100;

interface Stat {
  /** Text around the numbers. */
  parts: string[];
  plus: boolean[];
  values: number[];
}

function split(line: string) {
  const pieces = line.split(new RegExp(NUMBER, "g"));
  const parts = pieces.filter((_, index) => index % 2 === 0);
  const numbers = pieces.filter((_, index) => index % 2 === 1);
  return { key: parts.join("#"), parts, numbers };
}

/** Lines that differ only in their numbers are one stat, and their numbers add up. */
function stats(item: ParsedItem): Map<string, Stat> {
  const found = new Map<string, Stat>();
  for (const line of modLines(item)) {
    const { key, parts, numbers } = split(line);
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

export type Tone = "better" | "worse" | "neutral";

export interface Mark {
  tone: Tone;
  /** Appraised minus equipped, for each number: what swapping to the appraised item changes. Empty for a stat only the equipped item has. */
  deltas: number[];
}

export interface Annotation {
  /** By stat (see `statKey`), or by defence name (Armour, ...). */
  marks: Map<string, Mark>;
}

/** A modifier line with its numbers taken out: lines with the same key are one stat. */
export const statKey = (line: string): string => split(line).key;

// Which way is better is a small hand-written table until the engine knows. +1: higher is better,
// -1: lower is better, 0: not known, so the number is shown without a verdict. Anchored to the
// start of the line, so a line about enemies is not read as being about you.
const WORSE_WHEN_HIGHER = /^[+-]?#%? increased (mana cost|damage taken|attribute requirements)\b/i;
const BETTER_WHEN_HIGHER = /^[+-]?#%? reduced (mana cost|damage taken|attribute requirements)\b/i;

function direction(key: string): 1 | -1 | 0 {
  if (WORSE_WHEN_HIGHER.test(key)) return -1;
  if (BETTER_WHEN_HIGHER.test(key)) return 1;
  return /\breduced\b/i.test(key) ? 0 : 1;
}

function mark(deltas: number[], way: 1 | -1 | 0): Mark | undefined {
  const moved = deltas.filter(Boolean);
  if (moved.length === 0) return undefined;
  const sign = moved.every((d) => d > 0) ? 1 : moved.every((d) => d < 0) ? -1 : 0;
  const tone = way === 0 || sign === 0 ? "neutral" : sign * way > 0 ? "better" : "worse";
  return { tone, deltas };
}

/**
 * The equipped item read against the appraised one, as swapping to the appraised item would change
 * it: better or worse for a stat both have, neutral for a stat only one has.
 */
export function annotateEquipped(equipped: ParsedItem, incoming: ParsedItem): Annotation {
  const marks = new Map<string, Mark>();

  for (const name of DEFENCES) {
    const [worn, now] = [equipped, incoming].map((item) =>
      item.properties.find((property) => property.name === name)?.value.replace(/,/g, ""),
    );
    if (worn === undefined || now === undefined) continue;
    const found = mark([round(Number(now) - Number(worn))], 1);
    if (found) marks.set(name, found);
  }
  // Its modifiers are hidden, not absent, so there is nothing to read against.
  if (incoming.unidentified) return { marks };

  const worn = stats(equipped);
  const appraised = stats(incoming);
  for (const [key, stat] of worn) {
    const other = appraised.get(key);
    if (!other) {
      marks.set(key, { tone: "neutral", deltas: [] });
      continue;
    }
    const found = mark(
      stat.values.map((value, i) => round((other.values[i] ?? 0) - value)),
      direction(key),
    );
    if (found) marks.set(key, found);
  }

  return { marks };
}

/**
 * The same facts seen from the appraised item's lines, so both cards read alike: the verdict and
 * change of a shared stat are the same on both, a stat only one item has is neutral on its card.
 */
export function annotateIncoming(equipped: ParsedItem, incoming: ParsedItem): Annotation {
  const { marks: onEquipped } = annotateEquipped(equipped, incoming);
  const marks = new Map<string, Mark>();
  for (const name of DEFENCES) {
    const found = onEquipped.get(name);
    if (found) marks.set(name, found);
  }
  if (incoming.unidentified) return { marks };

  const worn = stats(equipped);
  for (const key of stats(incoming).keys()) {
    const found = worn.has(key) ? onEquipped.get(key) : { tone: "neutral" as const, deltas: [] };
    if (found) marks.set(key, found);
  }
  return { marks };
}
