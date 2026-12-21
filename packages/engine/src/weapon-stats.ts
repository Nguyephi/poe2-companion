/**
 * A weapon's shown stats (the numbers at the top of its in-game copy) from its base and its local
 * lines. Pure: the caller passes the base's numbers and a classifier that says which lines are
 * local on this weapon's class, so the engine depends on neither @poe2/data nor @poe2/items.
 */

export type DamageType = "fire" | "cold" | "lightning" | "chaos";
type ElementalType = "fire" | "cold" | "lightning";

export interface DamageRange {
  min: number;
  max: number;
}

export interface WeaponLine {
  text: string;
}

/** The parts of a parsed item (ParsedItem in @poe2/items) that can hold weapon-stat lines. */
export interface WeaponItem {
  quality: number | null;
  implicits: readonly { lines: readonly WeaponLine[] }[];
  explicits: readonly { lines: readonly WeaponLine[] }[];
  runes: readonly WeaponLine[];
  enchants: readonly WeaponLine[];
}

/** Matches `WeaponBase` in @poe2/data (`weaponBase(name)`). Units as in the data. */
export interface WeaponBase {
  physicalMin: number;
  physicalMax: number;
  /** 1400 is 14.00%. */
  criticalHitChance: number;
  /** Milliseconds per attack. */
  attackTime: number;
  /** Hidden "25% of base damage is cold", by type. */
  baseDamageAs: Partial<Record<DamageType, number>>;
  /** Hidden added damage, by type. */
  addedBase: Partial<Record<DamageType, DamageRange>>;
}

export interface WeaponStats {
  /** Null when the weapon shows no physical damage (a fully converted base). */
  physical: DamageRange | null;
  /** Non-zero types only, in the game's order: fire, cold, lightning. */
  elemental: { type: ElementalType; min: number; max: number }[];
  chaos: DamageRange | null;
  /** Percent, rounded to 2 dp as the game shows it. */
  criticalHitChance: number;
  /** Rounded to 2 dp as the game shows it. */
  attacksPerSecond: number;
  /** Average hit × attacks per second, from the shown (rounded) values. Not rounded. */
  dps: { physical: number; elemental: number; chaos: number; total: number };
  /** Weapon-stat lines the classifier did not call local, so they were not applied. */
  unclassified: string[];
  /**
   * Local lines known to change the weapon's stats that are not handled, so the shown numbers are
   * incomplete: "increased Explicit Elemental Damage Modifier magnitudes", the "reduced" forms of
   * the lines we read, and any weapon-stat line that still holds a roll range such as "5(3-5)".
   */
  unsupported: string[];
  /**
   * True when the base has a hidden "% of base damage is X" part and local increased physical
   * (lines plus quality) is above 0. The order of the floor split and the local increase, and
   * whether the converted part is scaled, are not confirmed in game. Callers must show nothing
   * while this is true, until an in-game copy confirms the order.
   */
  unverified: boolean;
}

const ELEMENTS: readonly ElementalType[] = ["fire", "cold", "lightning"];
const DAMAGE_TYPES: readonly DamageType[] = [...ELEMENTS, "chaos"];

type Stat =
  | { kind: "added"; type: DamageType | "physical" }
  | { kind: "increasedPhysical" }
  | { kind: "attackSpeed" }
  | { kind: "critChance" };

/** The weapon-stat lines we read, by template. "Reduced" forms are reported as unsupported. */
const STATS = new Map<string, Stat>([
  ["Adds # to # Physical Damage", { kind: "added", type: "physical" }],
  ["Adds # to # Fire Damage", { kind: "added", type: "fire" }],
  ["Adds # to # Cold Damage", { kind: "added", type: "cold" }],
  ["Adds # to # Lightning Damage", { kind: "added", type: "lightning" }],
  ["Adds # to # Chaos Damage", { kind: "added", type: "chaos" }],
  ["#% increased Physical Damage", { kind: "increasedPhysical" }],
  ["#% increased Attack Speed", { kind: "attackSpeed" }],
  ["#% increased Critical Hit Chance", { kind: "critChance" }],
]);

/** Templates of local lines that change weapon stats but are not handled yet. */
const UNSUPPORTED = new Set([
  "#% increased Explicit Elemental Damage Modifier magnitudes",
  "#% reduced Physical Damage",
  "#% reduced Attack Speed",
  "#% reduced Critical Hit Chance",
]);

/** A roll range such as "(13-19)", as in PoB2 text and advanced copies. */
const ROLL_RANGE = /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/;
/** The rolled value right before a roll range: the "5" in "5(3-5)". */
const ROLLED_BEFORE_RANGE = /\d+(?:\.\d+)?(?=\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\))/g;

/**
 * A line's text with [Tag|Label] markup and its numbers removed. The same rule as `lineTemplate`
 * in @poe2/data, which the engine does not import.
 */
function lineTemplate(text: string): string {
  return text
    .replace(/\[[^\]|]*\|([^\]]*)\]/g, "$1")
    .replace(/\[([^\]]*)\]/g, "$1")
    .replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, "#")
    .replace(/\d+(?:\.\d+)?/g, "#")
    .trim();
}

const numbersIn = (text: string): number[] => (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

/**
 * A percentage as a whole number of hundredths (7.5 -> 750), so the maths below runs on whole
 * numbers and an exact .5 rounds up (floats gave 25 x 1.82 = 45.4999 -> 45). Exact for up to two
 * decimals; more decimals are first rounded to two, a tolerance of 0.005 percentage points.
 */
const hundredths = (percent: number) => Math.round(percent * 100);

/**
 * numerator / denominator rounded half up. For whole numbers below 2^53 the division is correctly
 * rounded, so an exact .5 stays .5 and any other value is at least 1 / denominator away from it.
 */
const roundDiv = (numerator: number, denominator: number) => Math.round(numerator / denominator);

const isRange = (range: DamageRange | undefined) =>
  range === undefined ||
  (Number.isFinite(range.min) &&
    Number.isFinite(range.max) &&
    range.min >= 0 &&
    range.min <= range.max);

function usable(base: WeaponBase): boolean {
  const numbers = [
    base.physicalMin,
    base.physicalMax,
    base.criticalHitChance,
    base.attackTime,
    ...DAMAGE_TYPES.map((type) => base.baseDamageAs[type] ?? 0),
  ];
  const percents = DAMAGE_TYPES.map((type) => base.baseDamageAs[type] ?? 0);
  return (
    numbers.every(Number.isFinite) &&
    base.attackTime > 0 &&
    base.physicalMin >= 0 &&
    base.physicalMin <= base.physicalMax &&
    base.criticalHitChance >= 0 &&
    percents.every((percent) => percent >= 0) &&
    percents.reduce((sum, percent) => sum + percent, 0) <= 100 &&
    DAMAGE_TYPES.every((type) => isRange(base.addedBase[type]))
  );
}

interface Totals {
  added: Record<DamageType | "physical", DamageRange>;
  increasedPhysical: number;
  attackSpeed: number;
  critChance: number;
  unclassified: string[];
  unsupported: string[];
}

function readLines(item: WeaponItem, isLocal: (line: string) => boolean): Totals {
  const zero = () => ({ min: 0, max: 0 });
  const totals: Totals = {
    added: { physical: zero(), fire: zero(), cold: zero(), lightning: zero(), chaos: zero() },
    increasedPhysical: 0,
    attackSpeed: 0,
    critChance: 0,
    unclassified: [],
    unsupported: [],
  };
  const lines = [
    ...item.implicits.flatMap((mod) => mod.lines),
    ...item.explicits.flatMap((mod) => mod.lines),
    ...item.runes,
    ...item.enchants,
  ];
  for (const { text } of lines) {
    // "5(3-5)%" would template as "##%": drop the rolled value so the range alone becomes "#".
    const template = lineTemplate(text.replace(ROLLED_BEFORE_RANGE, ""));
    const stat = STATS.get(template);
    const unsupported = UNSUPPORTED.has(template);
    if (!stat && !unsupported) continue;
    if (!isLocal(text)) {
      // An unsupported template that is not called local is not reported anywhere.
      if (stat) totals.unclassified.push(text);
      continue;
    }
    if (!stat || ROLL_RANGE.test(text)) {
      totals.unsupported.push(text);
      continue;
    }
    const [first = 0, second = 0] = numbersIn(text);
    if (stat.kind === "added") {
      totals.added[stat.type].min += first;
      totals.added[stat.type].max += second;
    } else {
      totals[stat.kind] += first;
    }
  }
  return totals;
}

const average = (range: DamageRange | null) => (range ? (range.min + range.max) / 2 : 0);
const nonZero = (range: DamageRange): DamageRange | null =>
  range.min === 0 && range.max === 0 ? null : range;

/**
 * The stats a weapon's in-game copy shows. `isLocal` says whether a line (numbers filled in) is a
 * local mod on this weapon's class; bind it with `line => isLocalLine(line, "Daggers")` from
 * @poe2/data. Global lines ("increased Elemental Damage with Attacks") never apply.
 *
 * Lines must be resolved: rolled values only, no "5(3-5)" roll ranges. A weapon-stat line that
 * still holds a range is not applied and is listed in `unsupported`. When `unverified` is true,
 * callers must show nothing. Returns null only when the base's numbers are unusable.
 */
export function weaponStats(
  item: WeaponItem,
  base: WeaponBase,
  isLocal: (line: string) => boolean,
): WeaponStats | null {
  if (!usable(base)) return null;
  const totals = readLines(item, isLocal);

  // The base splits into physical and its hidden "% of base damage is X" parts. Each part is
  // floored on its own, per end: 13 × 75% = 9.75 shows 9 physical on Crone Knife.
  const convertedPercent = DAMAGE_TYPES.reduce((sum, t) => sum + (base.baseDamageAs[t] ?? 0), 0);
  const split = (end: number, percent: number) => Math.floor((end * percent) / 100);

  // Quality adds to local increased physical, as in PoB2. Unconfirmed: no fixture has quality.
  const localPhysical = totals.increasedPhysical + (item.quality ?? 0);
  // Whole-number maths: round((part + added) x (100 + increased) / 100), half up.
  const physicalScale = 10000 + hundredths(localPhysical);
  const physicalEnd = (end: number, added: number) =>
    roundDiv((split(end, 100 - convertedPercent) + added) * physicalScale, 10000);
  const physical = nonZero({
    min: physicalEnd(base.physicalMin, totals.added.physical.min),
    max: physicalEnd(base.physicalMax, totals.added.physical.max),
  });

  // The converted parts are not scaled by local increased physical (unconfirmed).
  const typed = (type: DamageType): DamageRange => {
    const percent = base.baseDamageAs[type] ?? 0;
    const hidden = base.addedBase[type];
    return {
      min: split(base.physicalMin, percent) + (hidden?.min ?? 0) + totals.added[type].min,
      max: split(base.physicalMax, percent) + (hidden?.max ?? 0) + totals.added[type].max,
    };
  };

  const elemental = ELEMENTS.map((type) => ({ type, ...typed(type) })).filter(
    (range) => range.min !== 0 || range.max !== 0,
  );
  const chaos = nonZero(typed("chaos"));

  // Both in hundredths, from whole numbers: 1000 / attackTime x (100 + speed) / 100, times 100, is
  // 10 x (10000 + speed in hundredths) / attackTime; crit works the same way.
  const attacksPerSecond =
    roundDiv(10 * (10000 + hundredths(totals.attackSpeed)), base.attackTime) / 100;
  const criticalHitChance =
    roundDiv(base.criticalHitChance * (10000 + hundredths(totals.critChance)), 10000) / 100;

  const physicalDps = average(physical) * attacksPerSecond;
  const elementalDps = elemental.reduce((sum, range) => sum + average(range), 0) * attacksPerSecond;
  const chaosDps = average(chaos) * attacksPerSecond;

  return {
    physical,
    elemental,
    chaos,
    criticalHitChance,
    attacksPerSecond,
    dps: {
      physical: physicalDps,
      elemental: elementalDps,
      chaos: chaosDps,
      total: physicalDps + elementalDps + chaosDps,
    },
    unclassified: totals.unclassified,
    unsupported: totals.unsupported,
    unverified: convertedPercent > 0 && localPhysical > 0,
  };
}
