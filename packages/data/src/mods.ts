/**
 * Local mods: the lines on a weapon that change the weapon itself ("+23% increased Physical
 * Damage" on a dagger raises that dagger's own damage), as opposed to global lines that change the
 * character. The game's mod data marks them with stat ids that start with `local_`. Pure: it only
 * reshapes and checks data. `scripts/update.mjs` fetches it; `index.ts` serves it.
 *
 * Only mods that roll on gear (prefixes and suffixes that can spawn on some tag) are kept. A unique's own
 * lines have no spawn tags, so they cannot be tied to an item class and are not in this file yet.
 * Today `isLocalLine` answers for weapon classes only; armour classes need their base type tags.
 */

export interface ModStat {
  id: string;
  min: number;
  max: number;
}

export interface SpawnWeight {
  tag: string;
  weight: number;
}

export interface LocalMod {
  id: string;
  name: string;
  type: "prefix" | "suffix";
  stats: ModStat[];
  /** One template per text line, from `lineTemplate`. */
  lines: string[];
  /**
   * The game's spawn weights in source order: the first entry whose tag the item has decides, so
   * `{one_hand_weapon: 0}, {sword: 1}` rolls on two-hand swords only.
   */
  spawnWeights: SpawnWeight[];
}

/**
 * A line's text with its numbers and the [Tag|Label] markup removed, so a mod's own text
 * ("(20-24)% increased [Physical] Damage") and an item's line ("23% increased Physical Damage")
 * give the same string.
 */
export function lineTemplate(text: string): string {
  return text
    .replace(/\[[^\]|]*\|([^\]]*)\]/g, "$1")
    .replace(/\[([^\]]*)\]/g, "$1")
    .replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, "#")
    .replace(/\d+(?:\.\d+)?/g, "#")
    .trim();
}

// The tags each weapon class's bases carry in the game data (checked against base_items for patch
// 1.0.0.5.3). Wands, Sceptres and Staves have no "weapon" tag, so martial weapon mods do not roll
// on them. Armour classes are not here yet: their mods are tagged by base type (str_armour, ...).
const oneHand = ["default", "onehand", "weapon", "one_hand_weapon"];
const twoHand = ["default", "twohand", "weapon", "two_hand_weapon"];
const CLASS_TAGS = new Map<string, readonly string[]>([
  ["Claws", [...oneHand, "claw"]],
  ["Daggers", [...oneHand, "dagger"]],
  ["Spears", [...oneHand, "spear"]],
  ["Flails", [...oneHand, "flail"]],
  ["One Hand Swords", [...oneHand, "sword"]],
  ["One Hand Axes", [...oneHand, "axe"]],
  ["One Hand Maces", [...oneHand, "mace"]],
  ["Bows", [...twoHand, "ranged", "bow"]],
  ["Crossbows", [...twoHand, "ranged", "crossbow"]],
  ["Quarterstaves", [...twoHand, "warstaff"]],
  ["Two Hand Swords", [...twoHand, "sword"]],
  ["Two Hand Axes", [...twoHand, "axe"]],
  ["Two Hand Maces", [...twoHand, "mace"]],
  ["Talismans", [...twoHand, "talisman"]],
  ["Wands", ["default", "onehand", "wand"]],
  ["Sceptres", ["default", "onehand", "sceptre"]],
  ["Staves", ["default", "twohand", "staff"]],
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isLocalStat = (stat: ModStat) => stat.id.startsWith("local_");

/**
 * The rollable local mods of the raw RePoE `mods` export, sorted by id. A hybrid mod has local and
 * global stats ("+# to Accuracy Rating" with "% increased Light Radius"); its text lines are not
 * tied to stats, so a hybrid's line is kept only when a mod whose stats are all local also writes
 * it. That keeps Accuracy and drops Light Radius.
 */
export function trimLocalMods(raw: Record<string, unknown>): LocalMod[] {
  const found: LocalMod[] = [];
  for (const [id, entry] of Object.entries(raw)) {
    if (!isRecord(entry) || entry.domain !== "item") continue;
    if (entry.generation_type !== "prefix" && entry.generation_type !== "suffix") continue;
    if (typeof entry.text !== "string" || !Array.isArray(entry.stats)) continue;
    const stats: ModStat[] = [];
    for (const stat of entry.stats as unknown[]) {
      if (
        isRecord(stat) &&
        typeof stat.id === "string" &&
        typeof stat.min === "number" &&
        typeof stat.max === "number"
      ) {
        stats.push({ id: stat.id, min: stat.min, max: stat.max });
      }
    }
    if (!stats.some(isLocalStat)) continue;
    const spawnWeights: SpawnWeight[] = Array.isArray(entry.spawn_weights)
      ? (entry.spawn_weights as unknown[]).flatMap((spawn) =>
          isRecord(spawn) && typeof spawn.tag === "string" && typeof spawn.weight === "number"
            ? [{ tag: spawn.tag, weight: spawn.weight }]
            : [],
        )
      : [];
    if (!spawnWeights.some((spawn) => spawn.weight > 0)) continue;
    found.push({
      id,
      name: typeof entry.name === "string" ? entry.name : "",
      type: entry.generation_type,
      stats,
      lines: entry.text.split("\n").map(lineTemplate),
      spawnWeights,
    });
  }
  const pure = new Set(found.filter((mod) => mod.stats.every(isLocalStat)).flatMap((m) => m.lines));
  return found
    .map((mod) =>
      mod.stats.every(isLocalStat)
        ? mod
        : { ...mod, lines: mod.lines.filter((line) => pure.has(line)) },
    )
    .filter((mod) => mod.lines.length > 0)
    .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`Invalid mods: ${message}`);
}

/** Throws if the data is not a list of well formed local mods with unique ids. */
export function validateLocalMods(data: unknown): LocalMod[] {
  check(Array.isArray(data), "not a list");
  const seen = new Set<string>();
  for (const entry of data as unknown[]) {
    check(isRecord(entry), "an entry is not an object");
    const { id, name, type, stats, lines, spawnWeights } = entry;
    check(typeof id === "string" && id !== "", "an entry has no id");
    check(!seen.has(id), `${id} appears twice`);
    seen.add(id);
    check(typeof name === "string", `${id}: bad name`);
    check(type === "prefix" || type === "suffix", `${id}: bad type`);
    check(
      Array.isArray(stats) &&
        stats.every(
          (stat: unknown) =>
            isRecord(stat) &&
            typeof stat.id === "string" &&
            typeof stat.min === "number" &&
            typeof stat.max === "number",
        ) &&
        stats.some((stat: { id: string }) => stat.id.startsWith("local_")),
      `${id}: bad stats`,
    );
    check(
      Array.isArray(lines) && lines.length > 0 && lines.every((l) => typeof l === "string"),
      `${id}: bad lines`,
    );
    check(
      Array.isArray(spawnWeights) &&
        spawnWeights.every(
          (spawn: unknown) =>
            isRecord(spawn) && typeof spawn.tag === "string" && typeof spawn.weight === "number",
        ) &&
        spawnWeights.some((spawn: { weight: number }) => spawn.weight > 0),
      `${id}: bad spawn weights`,
    );
  }
  return data as LocalMod[];
}

/** Whether the mod can roll on an item with these tags: the first matching weight decides. */
const rollsOn = (mod: LocalMod, tags: readonly string[]): boolean =>
  (mod.spawnWeights.find((spawn) => tags.includes(spawn.tag))?.weight ?? 0) > 0;

/**
 * True when an item's line (numbers already filled in; the parser's `ModLine.text`) is a local
 * mod's line on that item class. False for a class we have no tags for, so an unknown class
 * never claims a line is local.
 */
export function isLocalLine(
  mods: readonly LocalMod[],
  line: string,
  itemClass: string | null,
): boolean {
  const tags = itemClass === null ? undefined : CLASS_TAGS.get(itemClass);
  if (!tags) return false;
  const template = lineTemplate(line);
  return mods.some((mod) => mod.lines.includes(template) && rollsOn(mod, tags));
}
