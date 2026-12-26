/**
 * The rules for allocating passive nodes, as the game plays them as far as the data tells us:
 * a node can be taken when a path of allocated nodes joins it to the character's start (its class
 * start, and its ascendancy start for ascendancy nodes), and removing a node also removes what that
 * cuts off. Pure: no React, no storage. `allocated` sets always include the roots.
 *
 * Locked nodes are ours, not the game's: neither they nor their only way to the start can be
 * removed. With a second way allocated, either of the two can go, so that other ways can be tried.
 *
 * Mastery nodes are the pictures behind clusters: the data gives them no text, and no node is only
 * reached through one, so they cannot be allocated or passed. Not modelled (the data does not say):
 * how many points a level gives, weapon sets, attribute choices, multiple-choice nodes. Unconfirmed:
 * whether a path may run through another class's start node (here it may not).
 */

export interface GraphNode {
  id: number;
  kind: string;
  links: readonly number[];
  ascendancy?: string;
  classStart?: readonly number[];
  blighted?: true;
  unlock?: { nodes: readonly number[]; ascendancy?: string };
}

export type Graph = ReadonlyMap<number, GraphNode>;

/** Whose tree this is: which class and ascendancy, and the nodes everything hangs from. */
export interface Setup {
  classIndex: number;
  /** The ascendancy id (`Shadow1`), or null if none is chosen. */
  ascendancy: string | null;
  roots: readonly number[];
}

export const buildGraph = (nodes: readonly GraphNode[]): Graph =>
  new Map(nodes.map((node) => [node.id, node]));

/** The roots for a class and ascendancy given by name, or null if the class is unknown. */
export function setupFor(
  tree: {
    classes: readonly {
      name: string;
      ascendancies: readonly { id: string; name: string | null }[];
    }[];
    nodes: readonly GraphNode[];
  },
  className: string | null,
  ascendancyName: string | null,
): Setup | null {
  const classIndex = tree.classes.findIndex((entry) => entry.name === className);
  const start =
    classIndex === -1 ? undefined : tree.nodes.find((n) => n.classStart?.includes(classIndex));
  if (!start) return null;
  const ascendancy =
    tree.classes[classIndex]?.ascendancies.find((a) => a.name !== null && a.name === ascendancyName)
      ?.id ?? null;
  const ascendancyStart = ascendancy
    ? tree.nodes.find((n) => n.kind === "ascendancy-start" && n.ascendancy === ascendancy)
    : undefined;
  return {
    classIndex,
    ascendancy: ascendancyStart ? ascendancy : null,
    roots: ascendancyStart ? [start.id, ascendancyStart.id] : [start.id],
  };
}

/** Why a node can never be allocated for this character, or null if it can. */
export function notAllocatableBecause(graph: Graph, setup: Setup, id: number): string | null {
  const node = graph.get(id);
  if (!node) return "That node is not on the tree.";
  if (node.blighted || node.kind === "mastery") {
    return "This node cannot be allocated from the tree.";
  }
  if (node.unlock?.ascendancy && node.unlock.ascendancy !== setup.ascendancy) {
    return "Only another ascendancy can unlock this node.";
  }
  if (node.classStart && !node.classStart.includes(setup.classIndex)) {
    return "This is another class's starting point.";
  }
  if (node.ascendancy && node.ascendancy !== setup.ascendancy) {
    return "This node belongs to another ascendancy.";
  }
  return null;
}

/** Whether what must be allocated before this node is. */
const isOpen = (graph: Graph, allocated: ReadonlySet<number>, id: number) =>
  graph.get(id)?.unlock?.nodes.every((need) => allocated.has(need)) ?? true;

/** The nodes that must be allocated before this one and are not yet. */
export const missingUnlocks = (graph: Graph, allocated: ReadonlySet<number>, id: number) =>
  (graph.get(id)?.unlock?.nodes ?? []).filter((need) => !allocated.has(need));

/**
 * The nodes to allocate to reach `target`, nearest first: the way from anything joined to a root
 * that costs the fewest points. Going through a branch that is allocated but not joined is free.
 * Empty if the target is allocated and joined; null if it cannot be allocated or nothing leads to it.
 */
export function pathTo(
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
  target: number,
): number[] | null {
  const joined = connectedFromRoots(graph, allocated, setup);
  if (joined.has(target)) return [];
  if (!allocated.has(target) && notAllocatableBecause(graph, setup, target) !== null) return null;

  const from = new Map<number, number | null>([...joined].map((id) => [id, null]));
  // By cost: `now` holds nodes at the current number of points, `next` those one point further.
  let now = [...joined];
  const done = new Set<number>();
  while (now.length > 0 && !done.has(target)) {
    const next: [number, number][] = [];
    for (let i = 0; i < now.length; i++) {
      const id = now[i] as number;
      if (done.has(id)) continue;
      done.add(id);
      for (const to of graph.get(id)?.links ?? []) {
        if (from.has(to)) continue;
        if (!isOpen(graph, allocated, to)) continue;
        if (allocated.has(to)) {
          from.set(to, id);
          now.push(to);
        } else if (notAllocatableBecause(graph, setup, to) === null) {
          next.push([to, id]);
        }
      }
    }
    now = [];
    for (const [to, id] of next) {
      if (from.has(to)) continue;
      from.set(to, id);
      now.push(to);
    }
  }
  if (!from.has(target)) return null;

  const path: number[] = [];
  for (let id: number | null | undefined = target; id != null; id = from.get(id)) {
    if (!allocated.has(id)) path.unshift(id);
  }
  return path;
}

/** Everything allocated that can be reached from `from` through allocated nodes. */
function flood(graph: Graph, allocated: ReadonlySet<number>, from: Iterable<number>): Set<number> {
  const seen = new Set<number>(from);
  const queue = [...seen];
  for (let at = 0; at < queue.length; at++) {
    // A locked node still waiting to be unlocked joins nothing to anything.
    if (!isOpen(graph, allocated, queue[at] as number)) continue;
    for (const next of graph.get(queue[at] as number)?.links ?? []) {
      if (allocated.has(next) && !seen.has(next) && isOpen(graph, allocated, next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** The allocated nodes that are joined to a root through allocated nodes. */
export const connectedFromRoots = (
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
): Set<number> => flood(graph, allocated, setup.roots);

/** The branches held by locked nodes: each with every allocated node joined to it. */
export const heldByLocks = (
  graph: Graph,
  allocated: ReadonlySet<number>,
  locked: ReadonlySet<number>,
): Set<number> =>
  flood(
    graph,
    allocated,
    [...locked].filter((id) => allocated.has(id)),
  );

/**
 * What stays of `allocated`: what is joined to a root, the branches of locked nodes, and `loose`
 * nodes. Dropping one node can close another it had unlocked, so this repeats until nothing changes.
 */
export function keepJoined(
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
  locked: ReadonlySet<number>,
  loose: ReadonlySet<number>,
): Set<number> {
  let within = new Set([...allocated, ...setup.roots]);
  for (;;) {
    const joined = connectedFromRoots(graph, within, setup);
    const held = heldByLocks(graph, within, locked);
    const next = new Set(
      [...within].filter((id) => joined.has(id) || held.has(id) || loose.has(id)),
    );
    if (next.size === within.size) return next;
    within = next;
  }
}

/**
 * Removes a node and whatever that cuts off. Nodes that nothing joined before stay (some characters
 * may allocate those). A root, a locked node, or a node not allocated, changes nothing. Nor does a
 * node that a locked one needs to stay joined to the start: `heldFor` then names the locked ones.
 */
export function release(
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
  target: number,
  locked: ReadonlySet<number> = new Set(),
): { allocated: Set<number>; removed: number[]; heldFor: number[] } {
  if (!allocated.has(target) || setup.roots.includes(target) || locked.has(target)) {
    return { allocated: new Set(allocated), removed: [], heldFor: [] };
  }
  const rest = new Set(allocated);
  rest.delete(target);
  const joined = connectedFromRoots(graph, allocated, setup);
  const held = heldByLocks(graph, allocated, locked);
  const loose = new Set([...rest].filter((id) => !joined.has(id) && !held.has(id)));
  const kept = keepJoined(graph, rest, setup, locked, loose);
  const still = connectedFromRoots(graph, kept, setup);
  const heldFor = [...locked].filter((id) => joined.has(id) && !still.has(id));
  if (heldFor.length > 0) return { allocated: new Set(allocated), removed: [], heldFor };
  return { allocated: kept, removed: [...allocated].filter((id) => !kept.has(id)), heldFor };
}

/** Points spent: nodes of the main tree and of the ascendancy, not counting the roots. */
export function pointsUsed(
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
): { main: number; ascendancy: number } {
  let main = 0;
  let ascendancy = 0;
  for (const id of allocated) {
    if (setup.roots.includes(id)) continue;
    if (graph.get(id)?.ascendancy) ascendancy++;
    else main++;
  }
  return { main, ascendancy };
}
