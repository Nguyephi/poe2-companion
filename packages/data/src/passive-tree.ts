/**
 * The passive skill tree: nodes, their links and positions, and the classes. Pure: it only
 * reshapes and checks the official export (grindinggear/poe2-skilltree-export). `scripts/update.mjs`
 * fetches it; `passive-tree-data.ts` serves it. Icons are kept as names: `scripts/update-tree.mjs`
 * fetches the export's pictures and says where on them each name is.
 */

export const NODE_KINDS = [
  "small",
  "notable",
  "keystone",
  "mastery",
  "socket",
  "ascendancy-start",
] as const;
export type NodeKind = (typeof NODE_KINDS)[number];

export interface PassiveNode {
  /** The export's `skill` number, the same id a PoB2 build lists. */
  id: number;
  name: string;
  /** One entry per line of the node's text, with the game's [Tag|Shown] markup removed. */
  stats: string[];
  kind: NodeKind;
  x: number;
  y: number;
  /** Ids of the nodes it connects to. Links go both ways; sorted. */
  links: number[];
  /** Ascendancy it belongs to (`Marauder1`), for its nodes and its start. */
  ascendancy?: string;
  /** Indexes into `classes` that start here. */
  classStart?: number[];
  /**
   * Delirium anoint nodes and Sinister sockets: in the export but linked to nothing, so they
   * cannot be allocated from the tree.
   */
  blighted?: true;
  /** The export hides the links of this node in the game; a viewer should not draw them. */
  hideLinks?: true;
  /** Attributes the node grants. */
  attributes?: { str: number; dex: number; int: number };
  /** Name of its icon on the export's sprite sheets. */
  icon?: string;
  /** Name of a mastery's background picture. */
  effect?: string;
  /**
   * The links drawn as an arc: the other node, and the middle of the circle both ends lie on.
   * Told once per link, on the node with the lower id. Other links are straight.
   */
  curves?: [to: number, x: number, y: number][];
  /**
   * All of these must be allocated before it can be; `ascendancy` must also be the chosen one. For a
   * few Duelist nodes the export names nodes it does not hold: those can never be allocated.
   */
  unlock?: { nodes: number[]; ascendancy?: string };
}

/** What a class has in place of a node. Its id, place and links stay the node's own. */
export interface NodeOverride {
  node: number;
  name: string;
  stats: string[];
  kind: NodeKind;
  icon?: string;
  attributes?: { str: number; dex: number; int: number };
}

export interface PassiveClass {
  name: string;
  str: number;
  dex: number;
  int: number;
  /** `name` is null for an ascendancy the export lists but the game has not named yet. */
  ascendancies: {
    id: string;
    name: string | null;
    /** From the ascendancy's start node to the middle of its picture. */
    offset?: [x: number, y: number];
  }[];
  overrides?: NodeOverride[];
}

export interface PassiveTree {
  classes: PassiveClass[];
  nodes: PassiveNode[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
function check(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(`Passive tree: ${message}`);
}

/**
 * "+5 to [Life|Life] and [Energy Shield]" -> "+5 to Life and Energy Shield", and
 * "Grants Skill: <underline>{Scapegoat}" -> "Grants Skill: Scapegoat".
 */
export const cleanStat = (text: string): string =>
  text
    .replace(/\[([^\]|]*)\|([^\]]*)\]/g, "$2")
    .replace(/\[([^\]]*)\]/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/\{([^}]*)\}/g, "$1");

function kindOf(node: Raw): NodeKind {
  if (node.isKeystone) return "keystone";
  if (node.isMastery) return "mastery";
  if (node.isJewelSocket) return "socket";
  if (node.isAscendancyStart) return "ascendancy-start";
  return node.isNotable ? "notable" : "small";
}

/** "Art/2DArt/SkillIcons/passives/life1.png" -> "passives/life1". */
export const artName = (path: string): string =>
  path
    .replace(
      /^Art\/2DArt\/(SkillIcons|UIImages\/InGame\/PassiveMastery\/MasteryBackgroundGraphic)\//,
      "",
    )
    .replace(/\.png$/, "");

function attributesOf(node: Raw) {
  const str = Number(node.grantedStrength ?? 0);
  const dex = Number(node.grantedDexterity ?? 0);
  const int = Number(node.grantedIntelligence ?? 0);
  return str || dex || int ? { str, dex, int } : undefined;
}

function statsOf(id: number, raw: unknown): string[] {
  return ((raw as unknown[]) ?? []).flatMap((text) => {
    check(typeof text === "string", `node ${id} has a stat that is not text`);
    return cleanStat(text)
      .split("\n")
      .filter((line) => line.trim() !== "");
  });
}

/** Reshapes the export. Throws on anything it does not understand rather than guessing. */
export function trimPassiveTree(raw: unknown): PassiveTree {
  check(isRecord(raw) && isRecord(raw.nodes) && Array.isArray(raw.classes), "not an export");
  const entries = Object.entries(raw.nodes).filter(([key]) => key !== "root");
  const ids = new Set<number>();
  const links = new Map<number, Set<number>>();
  for (const [key, node] of entries) {
    check(isRecord(node) && isNumber(node.skill), `node ${key} has no skill number`);
    check(String(node.skill) === key, `node key ${key} differs from its skill ${node.skill}`);
    check(!ids.has(node.skill), `node ${node.skill} appears twice`);
    ids.add(node.skill);
    links.set(node.skill, new Set());
  }
  const link = (from: number, to: unknown) => {
    const target = Number(to);
    if (to === "root" || target === from) return; // The export's own anchor, and a self-link.
    check(ids.has(target), `node ${from} links to ${String(to)}, which does not exist`);
    links.get(from)?.add(target);
    links.get(target)?.add(from);
  };

  const nodes: PassiveNode[] = [];
  for (const [, entry] of entries) {
    check(isRecord(entry), "a node is not an object");
    const node: Raw = entry;
    const id = node.skill as number;
    check(isNumber(node.x) && isNumber(node.y), `node ${id} has no position`);
    check(typeof node.name === "string", `node ${id} has no name`);
    check(Array.isArray(node.out) && Array.isArray(node.in), `node ${id}: links are not a list`);
    for (const to of [...node.out, ...node.in] as unknown[]) link(id, to);
    const stats = statsOf(id, node.stats);
    const out: PassiveNode = {
      id,
      name: cleanStat(node.name),
      stats,
      kind: kindOf(node),
      x: node.x,
      y: node.y,
      links: [],
    };
    if (typeof node.ascendancyId === "string") out.ascendancy = node.ascendancyId;
    if (Array.isArray(node.classStartIndex)) out.classStart = node.classStartIndex as number[];
    const attributes = attributesOf(node);
    if (attributes) out.attributes = attributes;
    if (typeof node.icon === "string" && node.icon) out.icon = artName(node.icon);
    if (typeof node.activeEffectImage === "string") out.effect = artName(node.activeEffectImage);
    if (isRecord(node.unlockConstraint)) {
      const { nodes: needs, ascendancy } = node.unlockConstraint;
      check(Array.isArray(needs) && needs.every(isNumber), `node ${id}: bad unlock`);
      out.unlock = { nodes: needs, ...(typeof ascendancy === "string" ? { ascendancy } : {}) };
    }
    if (node.isBlighted) out.blighted = true;
    if (node.hideConnection) out.hideLinks = true;
    nodes.push(out);
  }
  for (const node of nodes) node.links = [...(links.get(node.id) ?? [])].sort((a, b) => a - b);
  nodes.sort((a, b) => a.id - b.id);

  // Curves: the export names the circle of some links; neighbours on one orbit share their group's.
  const groups = isRecord(raw.groups) ? raw.groups : {};
  const source = (id: number) => (raw.nodes as Raw)[String(id)] as Raw;
  const named = (from: number, to: number) => {
    const list = (source(from).connections as Raw[] | undefined) ?? [];
    return list.find((entry) => Number(entry.to) === to);
  };
  for (const node of nodes) {
    for (const to of node.links) {
      if (to < node.id) continue;
      const circle = named(node.id, to) ?? named(to, node.id);
      let middle: unknown[] | null = null;
      if (circle) middle = circle.orbit ? [circle.orbitX, circle.orbitY] : null;
      else {
        const [a, b] = [source(node.id), source(to)];
        const group = groups[String(a.group)];
        if (a.orbit && a.group === b.group && a.orbit === b.orbit && isRecord(group)) {
          middle = [group.x, group.y];
        }
      }
      if (!middle) continue;
      const [x, y] = middle;
      check(isNumber(x) && isNumber(y), `node ${node.id}: bad curve`);
      (node.curves ??= []).push([to, x, y]);
    }
  }

  const classes = raw.classes.map((entry): PassiveClass => {
    check(isRecord(entry) && typeof entry.name === "string", "a class has no name");
    const ascendancies = ((entry.ascendancies as Raw[]) ?? []).map((ascendancy) => {
      check(
        typeof ascendancy.id === "string" &&
          (typeof ascendancy.name === "string" || ascendancy.name === null),
        `${entry.name}: bad ascendancy`,
      );
      const { offsetX, offsetY } = ascendancy;
      return {
        id: ascendancy.id,
        name: ascendancy.name,
        ...(isNumber(offsetX) && isNumber(offsetY)
          ? { offset: [offsetX, offsetY] as [number, number] }
          : {}),
      };
    });
    const texts = isRecord(raw.skillOverrides) ? raw.skillOverrides : {};
    // The export also names a node it does not hold: there is nothing to change there.
    const pairs = Object.entries((entry.overridePairs as Raw) ?? {}).filter(([from]) =>
      ids.has(Number(from)),
    );
    const overrides = pairs.map(([from, to]): NodeOverride => {
      const id = Number(from);
      const text = texts[String(to)];
      check(
        isRecord(text) && typeof text.name === "string",
        `class ${entry.name}: no text for ${String(to)}`,
      );
      const attributes = attributesOf(text);
      return {
        node: id,
        name: cleanStat(text.name),
        stats: statsOf(id, text.stats),
        kind: kindOf(text),
        ...(typeof text.icon === "string" && text.icon ? { icon: artName(text.icon) } : {}),
        ...(attributes ? { attributes } : {}),
      };
    });
    const { base_str: str, base_dex: dex, base_int: int } = entry;
    check([str, dex, int].every(isNumber), `class ${entry.name}: bad attributes`);
    return {
      name: entry.name,
      str: str as number,
      dex: dex as number,
      int: int as number,
      ascendancies,
      ...(overrides.length > 0 ? { overrides } : {}),
    };
  });
  // Worked out from the nodes: the export's own min/max leave out a few nodes at the edges.
  check(nodes.length > 0, "no nodes");
  const xs = nodes.map((node) => node.x);
  const ys = nodes.map((node) => node.y);
  return {
    classes,
    nodes,
    bounds: {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    },
  };
}

/** Checks a trimmed tree, as stored or after `trimPassiveTree`, and returns it typed. */
export function validatePassiveTree(data: unknown): PassiveTree {
  check(isRecord(data) && Array.isArray(data.nodes) && Array.isArray(data.classes), "not a tree");
  check(data.nodes.length > 0 && data.classes.length > 0, "empty");
  check(isRecord(data.bounds), "no bounds");
  const { minX, minY, maxX, maxY } = data.bounds;
  check([minX, minY, maxX, maxY].every(isNumber), "bad bounds");
  const nodes = data.nodes as unknown[];
  const byId = new Map<number, Raw>();
  for (const node of nodes) {
    check(isRecord(node) && isNumber(node.id), "a node has no id");
    check(!byId.has(node.id), `node ${node.id} appears twice`);
    byId.set(node.id, node);
  }
  for (const [id, node] of byId) {
    check(typeof node.name === "string", `node ${id}: no name`);
    check(
      typeof node.kind === "string" && (NODE_KINDS as readonly string[]).includes(node.kind),
      `node ${id}: unknown kind`,
    );
    check(
      Array.isArray(node.stats) && node.stats.every((text) => typeof text === "string"),
      `node ${id}: bad stats`,
    );
    check(isNumber(node.x) && isNumber(node.y), `node ${id}: bad position`);
    check(
      node.x >= (minX as number) &&
        node.x <= (maxX as number) &&
        node.y >= (minY as number) &&
        node.y <= (maxY as number),
      `node ${id}: position outside the bounds`,
    );
    check(Array.isArray(node.links) && node.links.every(isNumber), `node ${id}: bad links`);
    const linked = node.links as number[];
    check(
      linked.every((to, at) => at === 0 || (linked[at - 1] as number) < to),
      `node ${id}: links are not sorted`,
    );
    for (const to of linked) {
      check(to !== id, `node ${id}: linked to itself`);
      const other = byId.get(to);
      check(other !== undefined, `node ${id}: link to a node that does not exist`);
      check(
        Array.isArray(other.links) && other.links.includes(id),
        `node ${id}: link to ${to} is one-way`,
      );
    }
    check(
      node.ascendancy === undefined || typeof node.ascendancy === "string",
      `node ${id}: bad ascendancy`,
    );
    const grant = node.attributes;
    check(
      grant === undefined || (isRecord(grant) && [grant.str, grant.dex, grant.int].every(isNumber)),
      `node ${id}: bad attributes`,
    );
    check(
      (node.blighted === undefined || node.blighted === true) &&
        (node.hideLinks === undefined || node.hideLinks === true),
      `node ${id}: bad flag`,
    );
    check(
      (node.icon === undefined || typeof node.icon === "string") &&
        (node.effect === undefined || typeof node.effect === "string"),
      `node ${id}: bad art`,
    );
    check(
      node.curves === undefined ||
        (Array.isArray(node.curves) &&
          node.curves.every(
            (curve) =>
              Array.isArray(curve) &&
              curve.length === 3 &&
              curve.every(isNumber) &&
              linked.includes(curve[0] as number),
          )),
      `node ${id}: bad curve`,
    );
    check(
      node.unlock === undefined ||
        (isRecord(node.unlock) &&
          Array.isArray(node.unlock.nodes) &&
          node.unlock.nodes.every(isNumber)),
      `node ${id}: bad unlock`,
    );
    if (node.classStart !== undefined) {
      check(
        Array.isArray(node.classStart) &&
          node.classStart.every(
            (index) =>
              Number.isInteger(index) && index >= 0 && index < (data.classes as unknown[]).length,
          ),
        `node ${id}: class start names no class`,
      );
    }
  }
  for (const entry of data.classes) {
    check(isRecord(entry) && typeof entry.name === "string", "a class has no name");
    check(Array.isArray(entry.ascendancies), `${entry.name}: no ascendancies list`);
    check([entry.str, entry.dex, entry.int].every(isNumber), `class ${entry.name}: bad attributes`);
    check(
      entry.overrides === undefined ||
        (Array.isArray(entry.overrides) &&
          entry.overrides.every(
            (own) =>
              isRecord(own) &&
              isNumber(own.node) &&
              byId.has(own.node) &&
              typeof own.name === "string" &&
              (NODE_KINDS as readonly unknown[]).includes(own.kind) &&
              Array.isArray(own.stats) &&
              own.stats.every((text) => typeof text === "string"),
          )),
      `class ${entry.name}: bad override`,
    );
  }
  return data as unknown as PassiveTree;
}
