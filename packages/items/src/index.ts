/**
 * @poe2/items: turns the text PoE2 puts on the clipboard (Ctrl+C or Ctrl+Alt+C) into data.
 * Pure and deterministic. Lines it does not understand are kept in `unparsed`, never dropped.
 */

export { itemFingerprint } from "./fingerprint";
export {
  decodePobCode,
  readPobBuild,
  readPobItem,
  type PobBuild,
  type PobEquippedItem,
  type PobGem,
  type PobSkillGroup,
} from "./pob";

export type ModType = "prefix" | "suffix" | "implicit" | "unique";

export interface Roll {
  value: number;
  min: number;
  max: number;
}

export interface ModLine {
  /** The stat text with roll ranges and markers removed. */
  text: string;
  /** One entry for each number that was shown with a range, in order. */
  rolls: Roll[];
}

export interface Mod {
  /** `null` when a plain Ctrl+C copy does not say. */
  type: ModType | null;
  name: string | null;
  tier: number | null;
  tags: string[];
  /** Lower-case markers such as "fractured". */
  flags: string[];
  lines: ModLine[];
}

export interface ItemProperty {
  name: string;
  value: string;
  augmented: boolean;
}

export interface Requirements {
  level: number | null;
  str: number | null;
  dex: number | null;
  int: number | null;
}

export interface ParsedItem {
  itemClass: string | null;
  rarity: string | null;
  name: string | null;
  baseType: string | null;
  itemLevel: number | null;
  quality: number | null;
  properties: ItemProperty[];
  requirements: Requirements | null;
  sockets: string[];
  runes: ModLine[];
  enchants: ModLine[];
  implicits: Mod[];
  explicits: Mod[];
  corrupted: boolean;
  fractured: boolean;
  mirrored: boolean;
  unidentified: boolean;
  /** True for a Ctrl+Alt+C copy, which has a header for each modifier. */
  advanced: boolean;
  unparsed: string[];
}

const SECTION_BREAK = /^-{4,}$/;
const MARKER = /\s*\((implicit|rune|enchant|fractured|desecrated|crafted)\)$/;
const ROLL = /(-?\d+(?:\.\d+)?)\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
const MOD_HEADER =
  /^\{ (.*?)\b(Prefix|Suffix|Implicit|Unique) Modifier(?: "(.*)")?(?: \((?:Tier|Rank): (\d+)\))?(?: — (.*?))? \}$/;

const FLAG_LINES = {
  Corrupted: "corrupted",
  "Fractured Item": "fractured",
  Mirrored: "mirrored",
  Unidentified: "unidentified",
} as const;

function emptyItem(): ParsedItem {
  return {
    itemClass: null,
    rarity: null,
    name: null,
    baseType: null,
    itemLevel: null,
    quality: null,
    properties: [],
    requirements: null,
    sockets: [],
    runes: [],
    enchants: [],
    implicits: [],
    explicits: [],
    corrupted: false,
    fractured: false,
    mirrored: false,
    unidentified: false,
    advanced: false,
    unparsed: [],
  };
}

function parseModLine(raw: string): ModLine {
  const rolls: Roll[] = [];
  const text = raw.replace(ROLL, (_match, value: string, min: string, max: string) => {
    rolls.push({ value: Number(value), min: Number(min), max: Number(max) });
    return value;
  });
  return { text, rolls };
}

function parseModHeader(line: string): Mod | null {
  const match = MOD_HEADER.exec(line);
  if (!match) return null;
  const [, flags = "", type = "", name, tier, tags] = match;
  return {
    type: type.toLowerCase() as ModType,
    name: name ?? null,
    tier: tier ? Number(tier) : null,
    tags: tags ? tags.split(", ") : [],
    flags: flags.toLowerCase().split(" ").filter(Boolean),
    lines: [],
  };
}

/** Returns false if any part of the line is not a known requirement. */
function parseRequirements(item: ParsedItem, value: string): boolean {
  const requirements: Requirements = { level: null, str: null, dex: null, int: null };
  let allKnown = true;
  for (const part of value.split(", ")) {
    const level = /^Level (\d+)/.exec(part);
    const attribute = /^(\d+) (Str|Dex|Int)\b/.exec(part);
    if (level) requirements.level = Number(level[1]);
    else if (attribute) {
      const key = attribute[2]?.toLowerCase() as "str" | "dex" | "int";
      requirements[key] = Number(attribute[1]);
    } else allKnown = false;
  }
  item.requirements = requirements;
  return allKnown;
}

function parseHeader(item: ParsedItem, lines: string[]): void {
  const names: string[] = [];
  for (const line of lines) {
    if (line.startsWith("Item Class: ")) item.itemClass = line.slice("Item Class: ".length);
    else if (line.startsWith("Rarity: ")) item.rarity = line.slice("Rarity: ".length);
    else names.push(line);
  }
  const [first = null, second = null, ...rest] = names;
  if (second !== null) {
    item.name = first;
    item.baseType = second;
  } else if (item.rarity === "Magic" || item.rarity === "Currency") {
    // A magic item's base type is inside its name; splitting it needs base-item data.
    item.name = first;
  } else {
    item.baseType = first;
  }
  item.unparsed.push(...rest);
}

/** Splits the text into sections of non-blank lines, stopping at a second pasted item. */
function splitSections(text: string): { sections: string[][]; leftover: string[] } {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const second = lines.findIndex((line, i) => i > 0 && line.startsWith("Item Class: "));
  const own = second === -1 ? lines : lines.slice(0, second);
  const sections: string[][] = [[]];
  for (const line of own) {
    if (SECTION_BREAK.test(line)) sections.push([]);
    else sections.at(-1)?.push(line);
  }
  return { sections, leftover: second === -1 ? [] : lines.slice(second) };
}

export function parseItem(text: string): ParsedItem {
  const item = emptyItem();
  const { sections, leftover } = splitSections(text.replace(/^\uFEFF/, ""));
  item.advanced = sections.some((section) => section.some((line) => line.startsWith("{ ")));

  const hasHeader = sections[0]?.some((line) => /^(Item Class|Rarity): /.test(line)) ?? false;
  if (hasHeader) parseHeader(item, sections[0] ?? []);

  // In a plain copy nothing labels the explicit mods; they are the first unmarked section after
  // the item level. Anything unmarked after that (such as flavour text) stays unparsed.
  let plainExplicitsDone = false;

  for (const section of sections.slice(hasHeader ? 1 : 0)) {
    let mod: Mod | null = null;
    let readPlainExplicit = false;

    for (const line of section) {
      const flag = FLAG_LINES[line as keyof typeof FLAG_LINES];
      if (flag) {
        item[flag] = true;
        continue;
      }

      const itemLevel = /^Item Level: (\d+)$/.exec(line);
      if (itemLevel) {
        item.itemLevel = Number(itemLevel[1]);
        continue;
      }

      if (line.startsWith("Sockets: ")) {
        item.sockets = line.slice("Sockets: ".length).split(/\s+/).filter(Boolean);
        continue;
      }

      if (line.startsWith("Requires: ")) {
        if (!parseRequirements(item, line.slice("Requires: ".length))) item.unparsed.push(line);
        continue;
      }

      if (line.startsWith("{")) {
        mod = parseModHeader(line);
        if (mod) (mod.type === "implicit" ? item.implicits : item.explicits).push(mod);
        else item.unparsed.push(line);
        continue;
      }

      const marker = MARKER.exec(line)?.[1];
      const body = line.replace(MARKER, "");

      if (marker === "rune") item.runes.push(parseModLine(body));
      else if (marker === "enchant") item.enchants.push(parseModLine(body));
      else if (mod) mod.lines.push(parseModLine(body));
      else if (marker === "implicit") {
        item.implicits.push(plainMod("implicit", [], body));
      } else if (!item.advanced && item.itemLevel !== null && !plainExplicitsDone) {
        item.explicits.push(plainMod(null, marker ? [marker] : [], body));
        readPlainExplicit = true;
      } else {
        const [, name, value] = /^([A-Z][A-Za-z ]*): (.+)$/.exec(line) ?? [];
        if (name && value && item.itemLevel === null) addProperty(item, name, value);
        else item.unparsed.push(line);
      }
    }

    plainExplicitsDone ||= readPlainExplicit;
  }

  if (item.explicits.some((m) => m.flags.includes("fractured"))) item.fractured = true;
  item.unparsed.push(...leftover);
  return item;
}

function plainMod(type: ModType | null, flags: string[], text: string): Mod {
  return { type, name: null, tier: null, tags: [], flags, lines: [parseModLine(text)] };
}

function addProperty(item: ParsedItem, name: string, raw: string): void {
  const augmented = raw.endsWith(" (augmented)");
  const value = raw.replace(/ \(augmented\)$/, "");
  item.properties.push({ name, value, augmented });
  if (name === "Quality") item.quality = Number.parseInt(value, 10);
}
