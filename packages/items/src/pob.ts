/**
 * Reads a Path of Building 2 build code: the character, its passives and skills, and its equipped
 * items as `ParsedItem`s. Pure: no network, and the code is never logged.
 *
 * The format follows Path of Building Community (PoE2), MIT licence,
 * https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2. This is our own code written
 * from how that program reads and writes builds; no file of it is copied, and no LGPL file
 * (such as its base64.lua) is used: decoding uses the platform's atob and DecompressionStream.
 * The PoB2 source each part follows is named next to it.
 */
import type { ModLine, ModType, ParsedItem, Roll } from "./index";
import { child, children, readXml, type XmlElement } from "./xml";

export interface PobGem {
  name: string;
  gemId: string | null;
  level: number | null;
  quality: number | null;
  enabled: boolean;
  support: boolean;
}

export interface PobSkillGroup {
  label: string | null;
  /** The item slot the gems are socketed in, when PoB records one. */
  slot: string | null;
  enabled: boolean;
  gems: PobGem[];
}

export interface PobEquippedItem {
  /** PoB's slot name, such as "Helmet", "Ring 1" or "Flask 2". */
  slot: string;
  item: ParsedItem;
}

export interface PobBuild {
  className: string | null;
  ascendancy: string | null;
  level: number | null;
  league: string | null;
  /** The active gem PoB shows the numbers for. */
  mainSkill: string | null;
  passiveNodeIds: number[];
  skillGroups: PobSkillGroup[];
  equipped: PobEquippedItem[];
}

const NOT_A_CODE = "This is not a Path of Building code.";
/** A real build is tens of kilobytes; this stops a hostile code from filling memory. */
const MAX_XML_BYTES = 5_000_000;

/**
 * A PoB code is base64url text (`-` and `_`) of zlib-compressed XML, as PoB2's
 * Classes/ImportTab.lua writes and reads it.
 */
export async function decodePobCode(code: string): Promise<string> {
  const base64 = code.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  if (!/^[A-Za-z0-9+/]+$/.test(base64)) throw new Error(NOT_A_CODE);

  let bytes: Uint8Array<ArrayBuffer>;
  try {
    bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), (c) =>
      c.charCodeAt(0),
    );
  } catch {
    throw new Error(NOT_A_CODE);
  }

  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_XML_BYTES) throw new RangeError("This build is too large to read.");
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error instanceof RangeError ? error : new Error(NOT_A_CODE);
  }

  const xml = new TextDecoder().decode(await new Blob(chunks as BlobPart[]).arrayBuffer());
  if (!xml.includes("<PathOfBuilding")) throw new Error(NOT_A_CODE);
  return xml;
}

const number = (value: string | undefined) => {
  const n = value === undefined || value === "" ? NaN : Number(value);
  return Number.isFinite(n) ? n : null;
};

const text = (value: string | undefined) => (value && value !== "None" ? value : null);

/** PoB numbers its sets: the active one is named on the parent, else the first one counts. */
const activeSet = (parent: XmlElement | undefined, name: string, active: string | undefined) => {
  const sets = children(parent, name);
  return sets.find((set) => set.attributes.id === active) ?? sets[0];
};

/**
 * The save format: Modules/Build.lua (Build), Classes/TreeTab.lua (Tree, Spec),
 * Classes/SkillsTab.lua (Skills, SkillSet, Skill, Gem) and Classes/ItemsTab.lua (Items, ItemSet,
 * Slot) in PoB2.
 */
export function readPobBuild(xml: string): PobBuild {
  const root = readXml(xml);
  if (root.name === "PathOfBuilding") {
    throw new Error("This is a Path of Building build for Path of Exile 1.");
  }
  if (root.name !== "PathOfBuilding2") throw new Error("This is not a Path of Building build.");

  const info = child(root, "Build")?.attributes ?? {};

  const tree = child(root, "Tree");
  const specs = children(tree, "Spec");
  // Tree's activeSpec counts the Spec elements from 1.
  const spec = specs[(number(tree?.attributes.activeSpec) ?? 1) - 1] ?? specs[0];
  const passiveNodeIds = (spec?.attributes.nodes ?? "")
    .split(",")
    .map((id) => number(id.trim()))
    .filter((id) => id !== null);

  const skills = child(root, "Skills");
  const skillSet = activeSet(skills, "SkillSet", skills?.attributes.activeSkillSet) ?? skills;
  const skillGroups = children(skillSet, "Skill").map((skill): PobSkillGroup => ({
    label: text(skill.attributes.label),
    slot: text(skill.attributes.slot),
    enabled: skill.attributes.enabled !== "false",
    gems: children(skill, "Gem").map((gem) => ({
      name: gem.attributes.nameSpec ?? "",
      gemId: text(gem.attributes.gemId),
      level: number(gem.attributes.level),
      quality: number(gem.attributes.quality),
      enabled: gem.attributes.enabled !== "false",
      support:
        /SupportGem/.test(gem.attributes.gemId ?? "") ||
        (gem.attributes.skillId ?? "").startsWith("Support"),
    })),
  }));

  // Both numbers count from 1; mainActiveSkill counts only the group's active gems.
  const mainGroup = (number(child(root, "Build")?.attributes.mainSocketGroup) ?? 1) - 1;
  const mainIndex =
    (number(children(skillSet, "Skill")[mainGroup]?.attributes.mainActiveSkill) ?? 1) - 1;
  const actives = skillGroups[mainGroup]?.gems.filter((gem) => !gem.support) ?? [];
  const mainSkill = (actives[mainIndex] ?? actives[0])?.name || null;

  const items = child(root, "Items");
  const texts = new Map(children(items, "Item").map((item) => [item.attributes.id, item.text]));
  const itemSet = activeSet(items, "ItemSet", items?.attributes.activeItemSet) ?? items;
  const equipped: PobEquippedItem[] = [];
  for (const slot of children(itemSet, "Slot")) {
    const { name, itemId } = slot.attributes;
    // Weapon swaps ("Weapon 1 Swap", "Weapon 1 Set 3") are not what the character has equipped.
    if (!name || !itemId || itemId === "0" || /\b(Swap|Set \d+)$/.test(name)) continue;
    const itemText = texts.get(itemId);
    if (itemText !== undefined) equipped.push({ slot: name, item: readPobItem(itemText) });
  }

  return {
    className: text(info.className),
    ascendancy: text(info.ascendClassName),
    level: number(info.level),
    league: text(child(root, "Import")?.attributes.lastLeague),
    mainSkill,
    passiveNodeIds,
    skillGroups,
    equipped,
  };
}

const RANGE = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
/**
 * Lines the game shows with one decimal although their ranges are whole numbers. PoB2 keeps a
 * table of such stats; until our game data has it, this covers the ones seen in real items.
 * TODO(feat/data-loaders): take the precision from stat_translations in @poe2/data.
 */
const ONE_DECIMAL = [/Regeneration per second$/];
/**
 * PoB's default roll for a line that has a range but no position: defaultItemAffixQuality in
 * Modules/Main.lua, applied in Classes/Item.lua.
 */
const DEFAULT_POSITION = 0.5;

const decimals = (value: string) => value.split(".")[1]?.length ?? 0;

/**
 * PoB stores a roll as a position from 0 to 1 inside the range: value = min + position × (max −
 * min), rounded to the precision the game shows. As in PoB2's Modules/ItemTools.lua
 * (itemLib.applyRange); one position applies to every range on the line.
 */
export function applyRange(line: string, position: number): ModLine {
  const at = Math.min(1, Math.max(0, position));
  const extra = ONE_DECIMAL.some((pattern) => pattern.test(line)) ? 1 : 0;
  const rolls: Roll[] = [];
  const shown = line
    .replace(RANGE, (_match, low: string, high: string) => {
      const [min, max] = [Number(low), Number(high)];
      const scale = 10 ** Math.max(extra, decimals(low), decimals(high));
      const value = Math.round((min + at * (max - min)) * scale) / scale;
      rolls.push({ value, min, max });
      return String(value);
    })
    .replace(/\+-/g, "-");
  return { text: shown, rolls };
}

const FLAG_LINES = new Map<string, "corrupted" | "fractured" | "mirrored" | "unidentified">([
  ["Corrupted", "corrupted"],
  ["Fractured Item", "fractured"],
  ["Mirrored", "mirrored"],
  ["Unidentified", "unidentified"],
]);

/** Header lines PoB writes for itself; what they hold reaches us another way, or not at all. */
const BOOKKEEPING = new Set(["Unique ID", "Crafted", "Prefix", "Suffix", "Rune", "Implicits"]);
/**
 * PoB's property names, with the name the game shows. The values are as PoB stores them; they
 * have not yet been checked against an in-game copy of the same armour piece.
 */
const PROPERTIES = new Map([
  ["Armour", "Armour"],
  ["Evasion", "Evasion Rating"],
  ["Energy Shield", "Energy Shield"],
  ["Ward", "Ward"],
  ["Spirit", "Spirit"],
  ["Charm Slots", "Charm Slots"],
]);
const MOD_FLAGS = new Set([
  "prefix",
  "suffix",
  "fractured",
  "crafted",
  "desecrated",
  "enchant",
  "rune",
]);

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();

/** Splits `{tags:…}{prefix}{range:0.5}text` into its markers, roll position and text. */
function readModLine(
  line: string,
): { flags: string[]; position: number | null; body: string } | null {
  const flags: string[] = [];
  let position: number | null = null;
  let body = line;
  for (let marker = /^\{([^}]*)\}/.exec(body); marker; marker = /^\{([^}]*)\}/.exec(body)) {
    const [key = "", value] = (marker[1] ?? "").split(/:(.*)/);
    if (key === "range") position = number(value?.split(",")[0]);
    else if (MOD_FLAGS.has(key) && value === undefined) flags.push(key);
    else if (key !== "tags") return null; // such as {variant:1}: not something we can place
    body = body.slice(marker[0].length);
  }
  return { flags, position, body };
}

/**
 * Converts the text of one PoB item into the same shape as a copy from the game. The item text
 * format, including the "Implicits: N" count that covers runes and enchants, is PoB2's
 * Classes/Item.lua (ParseRaw and BuildRaw).
 */
export function readPobItem(source: string): ParsedItem {
  const item: ParsedItem = {
    itemClass: null, // PoB keeps only the base type; the class comes from base item data.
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

  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let at = 0;
  const rarity = /^Rarity: (.+)$/.exec(lines[0] ?? "")?.[1];
  if (rarity) {
    item.rarity = capitalise(rarity);
    at = 1;
  }
  // Rare and unique items have a name and a base type; others have one line holding both.
  if (item.rarity === "Rare" || item.rarity === "Unique") {
    item.name = lines[at] ?? null;
    item.baseType = lines[at + 1] ?? null;
    at += 2;
  } else if (item.rarity === "Magic") {
    item.name = lines[at++] ?? null;
  } else {
    item.baseType = lines[at++] ?? null;
  }

  let implicitCount: number | null = null;
  let modIndex = 0;
  for (const line of lines.slice(at)) {
    const flag = FLAG_LINES.get(line);
    if (flag) {
      item[flag] = true;
      continue;
    }

    if (implicitCount === null) {
      const [, key = "", value = ""] = /^([^:{]+): (.*)$/.exec(line) ?? [];
      if (key === "Implicits") implicitCount = number(value) ?? 0;
      if (BOOKKEEPING.has(key)) continue;
      if (key === "Item Level") item.itemLevel = number(value);
      else if (key === "Quality") item.quality = number(value) || null;
      else if (key === "Sockets") item.sockets = value.split(/\s+/).filter(Boolean);
      else if (key === "LevelReq") {
        const level = number(value);
        if (level) item.requirements = { level, str: null, dex: null, int: null };
      } else if (PROPERTIES.has(key)) {
        item.properties.push({ name: PROPERTIES.get(key) ?? key, value, augmented: false });
      } else item.unparsed.push(line);
      continue;
    }

    // Every line here counts towards "Implicits: N", read or not, so later lines keep their place.
    const isImplicit = modIndex++ < implicitCount;
    const mod = readModLine(line);
    if (!mod) {
      item.unparsed.push(line);
      continue;
    }
    const modLine = applyRange(mod.body, mod.position ?? DEFAULT_POSITION);

    if (mod.flags.includes("rune")) item.runes.push(modLine);
    else if (mod.flags.includes("enchant")) item.enchants.push(modLine);
    else {
      const type: ModType | null = isImplicit
        ? "implicit"
        : mod.flags.includes("prefix")
          ? "prefix"
          : mod.flags.includes("suffix")
            ? "suffix"
            : item.rarity === "Unique"
              ? "unique"
              : null;
      const flags = mod.flags.filter((f) => f !== "prefix" && f !== "suffix");
      // PoB gives no modifier names or tiers, only the affix type.
      const parsed = { type, name: null, tier: null, tags: [], flags, lines: [modLine] };
      (isImplicit ? item.implicits : item.explicits).push(parsed);
      if (flags.includes("fractured")) item.fractured = true;
    }
  }

  return item;
}
