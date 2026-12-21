/**
 * The rules for allocating passive nodes, as the game plays them as far as the data tells us:
 * a node can be taken when a path of allocated nodes joins it to the character's start (its class
 * start, and its ascendancy start for ascendancy nodes), and removing a node also removes what that
 * cuts off. Pure: no React, no storage. `allocated` sets always include the roots.
 *
 * Not modelled (the data does not say): how many points a level gives, weapon sets, attribute
 * choices, multiple-choice nodes, unlock constraints. Unconfirmed: whether a path may run through
 * another class's start node (here it may not), and whether a path may pass through the tree's
 * "mastery" nodes (here it may, and each costs a point).
 */

export interface GraphNode {
  id: number;
  kind: string;
  links: readonly number[];
  ascendancy?: string;
  classStart?: readonly number[];
  blighted?: true;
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
  if (node.blighted) return "This node cannot be allocated from the tree.";
  if (node.classStart && !node.classStart.includes(setup.classIndex)) {
    return "This is another class's starting point.";
  }
  if (node.ascendancy && node.ascendancy !== setup.ascendancy) {
    return "This node belongs to another ascendancy.";
  }
  return null;
}

/**
 * The nodes to allocate to reach `target`, nearest first: the shortest way from anything already
 * allocated. Empty if it is allocated; null if it cannot be allocated or nothing leads to it.
 */
export function pathTo(
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
  target: number,
): number[] | null {
  if (allocated.has(target)) return [];
  if (notAllocatableBecause(graph, setup, target) !== null) return null;

  const from = new Map<number, number | null>();
  const queue: number[] = [];
  // Only from what is joined to a root, the same test `release` uses for what stays.
  for (const id of connectedFromRoots(graph, allocated, setup)) {
    if (!from.has(id)) {
      from.set(id, null);
      queue.push(id);
    }
  }
  for (let at = 0; at < queue.length; at++) {
    const id = queue[at] as number;
    if (id === target) break;
    for (const next of graph.get(id)?.links ?? []) {
      if (from.has(next) || notAllocatableBecause(graph, setup, next) !== null) continue;
      from.set(next, id);
      queue.push(next);
    }
  }
  if (!from.has(target)) return null;

  const path: number[] = [];
  for (let id: number | null | undefined = target; id != null && from.get(id) != null;) {
    path.unshift(id);
    id = from.get(id);
  }
  return path;
}

/** The allocated nodes that are joined to a root through allocated nodes. */
export function connectedFromRoots(
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
): Set<number> {
  const seen = new Set<number>(setup.roots);
  const queue = [...setup.roots];
  for (let at = 0; at < queue.length; at++) {
    for (const next of graph.get(queue[at] as number)?.links ?? []) {
      if (allocated.has(next) && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** Removes a node and whatever that cuts off. A root, or a node not allocated, changes nothing. */
export function release(
  graph: Graph,
  allocated: ReadonlySet<number>,
  setup: Setup,
  target: number,
): { allocated: Set<number>; removed: number[] } {
  if (!allocated.has(target) || setup.roots.includes(target)) {
    return { allocated: new Set(allocated), removed: [] };
  }
  const rest = new Set(allocated);
  rest.delete(target);
  const kept = connectedFromRoots(graph, rest, setup);
  return { allocated: kept, removed: [...allocated].filter((id) => !kept.has(id)) };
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
