/**
 * The passive skill tree: nodes, their links and positions, and the classes. Pure: it only
 * reshapes and checks the official export (grindinggear/poe2-skilltree-export). `scripts/update.mjs`
 * fetches it; `passive-tree-data.ts` serves it. Icons and group arcs are left out on purpose: the
 * export has no images, and a viewer can draw straight links from the positions.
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
  /** Attributes the node grants. */
  attributes?: { str: number; dex: number; int: number };
}

export interface PassiveClass {
  name: string;
  str: number;
  dex: number;
  int: number;
  /** `name` is null for an ascendancy the export lists but the game has not named yet. */
  ascendancies: { id: string; name: string | null }[];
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

/** "+5 to [Life|Life] and [Energy Shield]" -> "+5 to Life and Energy Shield". */
export const cleanStat = (text: string): string =>
  text.replace(/\[([^\]|]*)\|([^\]]*)\]/g, "$2").replace(/\[([^\]]*)\]/g, "$1");

function kindOf(node: Raw): NodeKind {
  if (node.isKeystone) return "keystone";
  if (node.isMastery) return "mastery";
  if (node.isJewelSocket) return "socket";
  if (node.isAscendancyStart) return "ascendancy-start";
  return node.isNotable ? "notable" : "small";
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
    if (to === "root") return; // The export's own anchor, not a node.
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
    for (const to of [...((node.out as unknown[]) ?? []), ...((node.in as unknown[]) ?? [])])
      link(id, to);
    const stats = ((node.stats as unknown[]) ?? []).flatMap((text) => {
      check(typeof text === "string", `node ${id} has a stat that is not text`);
      return cleanStat(text).split("\n");
    });
    const out: PassiveNode = {
      id,
      name: node.name,
      stats,
      kind: kindOf(node),
      x: node.x,
      y: node.y,
      links: [],
    };
    if (typeof node.ascendancyId === "string") out.ascendancy = node.ascendancyId;
    if (Array.isArray(node.classStartIndex)) out.classStart = node.classStartIndex as number[];
    const str = Number(node.grantedStrength ?? 0);
    const dex = Number(node.grantedDexterity ?? 0);
    const int = Number(node.grantedIntelligence ?? 0);
    if (str || dex || int) out.attributes = { str, dex, int };
    nodes.push(out);
  }
  for (const node of nodes) node.links = [...(links.get(node.id) ?? [])].sort((a, b) => a - b);
  nodes.sort((a, b) => a.id - b.id);

  const classes = raw.classes.map((entry): PassiveClass => {
    check(isRecord(entry) && typeof entry.name === "string", "a class has no name");
    const ascendancies = ((entry.ascendancies as Raw[]) ?? []).map((ascendancy) => {
      check(
        typeof ascendancy.id === "string" &&
          (typeof ascendancy.name === "string" || ascendancy.name === null),
        `${entry.name}: bad ascendancy`,
      );
      return { id: ascendancy.id, name: ascendancy.name };
    });
    return {
      name: entry.name,
      str: Number(entry.base_str),
      dex: Number(entry.base_dex),
      int: Number(entry.base_int),
      ascendancies,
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
    check(Array.isArray(node.links), `node ${id}: bad links`);
    for (const to of node.links as unknown[]) {
      const other = isNumber(to) ? byId.get(to) : undefined;
      check(other !== undefined, `node ${id}: link to a node that does not exist`);
      check((other.links as number[]).includes(id), `node ${id}: link to ${to} is one-way`);
    }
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
  }
  return data as unknown as PassiveTree;
}
