/**
 * Base items (the "Skinning Knife" under a rare dagger): their class, requirements and base stats.
 * Pure: it only reshapes and checks data. `scripts/update.mjs` fetches it; `index.ts` serves it.
 */

/** A range such as armour, which is one number for most bases. */
export interface Range {
  min: number;
  max: number;
}

/** The data's own property keys: attack_time (ms), critical_strike_chance (1400 = 14%), armour, ... */
export type BaseProperties = Record<string, number | Range>;

/** The damage types a weapon base can hide in its implicit. */
export const HIDDEN_DAMAGE_TYPES = ["fire", "cold", "lightning", "chaos"] as const;
export type HiddenDamageType = (typeof HIDDEN_DAMAGE_TYPES)[number];

/**
 * What a weapon base's hidden implicit does to its damage (no text in the game): "25% of base
 * damage is cold" (Crone Knife) or hidden added damage. Absent when the base has none.
 */
export interface HiddenDamage {
  asPercent: Partial<Record<HiddenDamageType, number>>;
  added: Partial<Record<HiddenDamageType, Range>>;
}

export interface BaseItem {
  name: string;
  /** As the game's item copies write it: "Daggers", "Helmets", "Body Armours". */
  itemClass: string;
  dropLevel: number;
  requirements: { level: number; str: number; dex: number; int: number };
  /** Ids of the implicit mods (their hidden weapon damage is in `hiddenDamage`). */
  implicits: string[];
  properties: BaseProperties;
  hiddenDamage?: HiddenDamage;
}

// Classes left out on purpose: Jewel, TrapTool, gems, currency, maps and the like are not gear we
// compare. Add a class here (and its game name) to bring it in.
// The data names its classes one way and the game's item copies another. Only Daggers and Helmets
// are confirmed against real item copies (packages/items/fixtures); the rest follow the same
// pattern and are the best known names. An unknown class simply gets no comparison.
const GAME_CLASS = new Map<string, string>([
  ["Helmet", "Helmets"],
  ["Body Armour", "Body Armours"],
  ["Gloves", "Gloves"],
  ["Boots", "Boots"],
  ["Amulet", "Amulets"],
  ["Belt", "Belts"],
  ["Ring", "Rings"],
  ["Claw", "Claws"],
  ["Dagger", "Daggers"],
  ["Wand", "Wands"],
  ["Sceptre", "Sceptres"],
  ["Spear", "Spears"],
  ["Flail", "Flails"],
  ["One Hand Sword", "One Hand Swords"],
  ["One Hand Axe", "One Hand Axes"],
  ["One Hand Mace", "One Hand Maces"],
  ["Bow", "Bows"],
  ["Crossbow", "Crossbows"],
  ["Staff", "Staves"],
  ["Warstaff", "Quarterstaves"],
  ["Two Hand Sword", "Two Hand Swords"],
  ["Two Hand Axe", "Two Hand Axes"],
  ["Two Hand Mace", "Two Hand Maces"],
  ["Talisman", "Talismans"],
  ["TowerShield", "Shields"],
  ["Targe", "Shields"],
  ["CrestShield", "Shields"],
  ["Buckler", "Bucklers"],
  ["Focus", "Foci"],
  ["Quiver", "Quivers"],
  ["LifeFlask", "Life Flasks"],
  ["ManaFlask", "Mana Flasks"],
  ["UtilityFlask", "Charms"],
]);

export const GAME_CLASSES: readonly string[] = [...new Set(GAME_CLASS.values())];

export const toGameClass = (dataClass: string): string | undefined => GAME_CLASS.get(dataClass);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const count = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;

function trimProperties(value: unknown): BaseProperties {
  const kept: BaseProperties = {};
  if (!isRecord(value)) return kept;
  for (const [key, found] of Object.entries(value)) {
    if (key === "__proto__") continue;
    if (typeof found === "number") kept[key] = found;
    else if (isRecord(found) && typeof found.min === "number" && typeof found.max === "number") {
      kept[key] = { min: found.min, max: found.max };
    }
  }
  return kept;
}

const HIDDEN_PREFIX = "local_weapon_implicit_hidden_";
const HIDDEN_PERCENT = /^local_weapon_implicit_hidden_%_base_damage_is_(\w+)$/;
const HIDDEN_ADDED = /^local_weapon_implicit_hidden_added_(minimum|maximum)_(\w+)_damage$/;
const isHiddenType = (name: string): name is HiddenDamageType =>
  (HIDDEN_DAMAGE_TYPES as readonly string[]).includes(name);

/**
 * The hidden weapon damage of a base's implicits, read from the raw mods by id. Throws on a hidden
 * stat it does not understand (an unknown type, differing min and max, a repeated type, half an
 * added range), so a new patch cannot quietly give wrong weapon numbers.
 */
function hiddenDamageOf(
  implicitIds: string[],
  mods: Record<string, unknown>,
): HiddenDamage | undefined {
  const asPercent: HiddenDamage["asPercent"] = {};
  const low: HiddenDamage["asPercent"] = {};
  const high: HiddenDamage["asPercent"] = {};
  const fail = (id: string, why: string): never => {
    throw new Error(`Hidden weapon stat ${id}: ${why}`);
  };
  for (const implicitId of implicitIds) {
    const mod = mods[implicitId];
    if (!isRecord(mod) || !Array.isArray(mod.stats)) continue;
    for (const stat of mod.stats as unknown[]) {
      if (!isRecord(stat) || typeof stat.id !== "string") continue;
      if (!stat.id.startsWith(HIDDEN_PREFIX)) continue;
      if (typeof stat.min !== "number" || stat.min !== stat.max) {
        fail(stat.id, "min and max differ or are not numbers");
      }
      const value = stat.min as number;
      const percent = HIDDEN_PERCENT.exec(stat.id)?.[1];
      const added = HIDDEN_ADDED.exec(stat.id);
      const type = percent ?? added?.[2];
      if (type === undefined || !isHiddenType(type)) fail(stat.id, "unknown kind or type");
      const target = percent !== undefined ? asPercent : added?.[1] === "minimum" ? low : high;
      if (target[type as HiddenDamageType] !== undefined) fail(stat.id, "given twice");
      target[type as HiddenDamageType] = value;
    }
  }
  const addedRanges: HiddenDamage["added"] = {};
  for (const type of HIDDEN_DAMAGE_TYPES) {
    const [min, max] = [low[type], high[type]];
    if ((min === undefined) !== (max === undefined)) fail(type, "added range is incomplete");
    if (min !== undefined && max !== undefined) addedRanges[type] = { min, max };
  }
  if (Object.keys(asPercent).length === 0 && Object.keys(addedRanges).length === 0)
    return undefined;
  return { asPercent, added: addedRanges };
}

/**
 * The equippable bases of the raw RePoE export, by name. Internal "[DNT]" bases and ones that are
 * not released are left out. A released base wins over a unique-only one of the same name. When
 * released bases of one name differ (several drop tiers share a name), every variant is kept,
 * so nothing is chosen by input order.
 */
export function trimBaseItems(
  raw: Record<string, unknown>,
  mods: Record<string, unknown> = {},
): BaseItem[] {
  const found = new Map<
    string,
    { released: Map<string, BaseItem>; uniqueOnly: Map<string, BaseItem> }
  >();
  for (const entry of Object.values(raw)) {
    if (
      !isRecord(entry) ||
      typeof entry.name !== "string" ||
      typeof entry.item_class !== "string"
    ) {
      continue;
    }
    if (entry.name.startsWith("[")) continue;
    if (entry.release_state !== "released" && entry.release_state !== "unique_only") continue;
    const itemClass = toGameClass(entry.item_class);
    if (!itemClass) continue;
    const requirements = isRecord(entry.requirements) ? entry.requirements : {};
    const item: BaseItem = {
      name: entry.name,
      itemClass,
      dropLevel: count(entry.drop_level),
      requirements: {
        level: count(requirements.level),
        str: count(requirements.strength),
        dex: count(requirements.dexterity),
        int: count(requirements.intelligence),
      },
      implicits: Array.isArray(entry.implicits)
        ? entry.implicits.filter((id): id is string => typeof id === "string")
        : [],
      properties: trimProperties(entry.properties),
    };
    const hidden = hiddenDamageOf(item.implicits, mods);
    if (hidden) item.hiddenDamage = hidden;
    const kinds = found.get(item.name) ?? { released: new Map(), uniqueOnly: new Map() };
    found.set(item.name, kinds);
    (entry.release_state === "released" ? kinds.released : kinds.uniqueOnly).set(
      JSON.stringify(item),
      item,
    );
  }
  return [...found.values()]
    .flatMap(({ released, uniqueOnly }) => [
      ...(released.size > 0 ? released : uniqueOnly).values(),
    ])
    .sort((x, y) => x.name.localeCompare(y.name) || x.dropLevel - y.dropLevel);
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`Invalid base items: ${message}`);
}

function checkHiddenDamage(name: unknown, value: unknown): void {
  const ok =
    isRecord(value) &&
    isRecord(value.asPercent) &&
    isRecord(value.added) &&
    Object.entries(value.asPercent).every(([type, n]) => isHiddenType(type) && isCount(n)) &&
    Object.entries(value.added).every(
      ([type, range]) =>
        isHiddenType(type) &&
        isRecord(range) &&
        isCount(range.min) &&
        isCount(range.max) &&
        range.min <= range.max,
    );
  const empty =
    isRecord(value) &&
    isRecord(value.asPercent) &&
    isRecord(value.added) &&
    Object.keys(value.asPercent).length + Object.keys(value.added).length === 0;
  check(ok && !empty, `${String(name)}: bad hidden damage`);
}

/** Throws if the data is not a list of well formed base items with no exact repeats. */
export function validateBaseItems(data: unknown): BaseItem[] {
  check(Array.isArray(data), "not a list");
  const seen = new Set<string>();
  for (const entry of data as unknown[]) {
    check(isRecord(entry), "an entry is not an object");
    const { name, itemClass, dropLevel, requirements, implicits, properties } = entry;
    check(typeof name === "string" && name !== "", "an entry has no name");
    check(!seen.has(JSON.stringify(entry)), `${name} appears twice`);
    seen.add(JSON.stringify(entry));
    check(
      typeof itemClass === "string" && GAME_CLASSES.includes(itemClass),
      `${name}: unknown class`,
    );
    check(isCount(dropLevel), `${name}: bad drop level`);
    check(
      isRecord(requirements) &&
        ["level", "str", "dex", "int"].every((k) => isCount(requirements[k])),
      `${name}: bad requirements`,
    );
    check(
      Array.isArray(implicits) && implicits.every((id) => typeof id === "string"),
      `${name}: bad implicits`,
    );
    check(isRecord(properties), `${name}: bad properties`);
    if (entry.hiddenDamage !== undefined) checkHiddenDamage(name, entry.hiddenDamage);
    for (const [key, value] of Object.entries(properties)) {
      const range =
        isRecord(value) && typeof value.min === "number" && typeof value.max === "number";
      check(typeof value === "number" || range, `${name}: bad property ${key}`);
    }
  }
  return data as BaseItem[];
}
