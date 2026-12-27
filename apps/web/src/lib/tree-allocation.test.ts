import { describe, expect, it } from "vitest";
import {
  buildGraph,
  connectedFromRoots,
  missingUnlocks,
  notAllocatableBecause,
  pathTo,
  pointsUsed,
  release,
  setupFor,
  type GraphNode,
  type Setup,
} from "./tree-allocation";

const node = (id: number, links: number[], extra: Partial<GraphNode> = {}): GraphNode => ({
  id,
  kind: "small",
  links,
  ...extra,
});

/**
 * 0 is our class start. The loop 1-2-3-5-4-1, a dead end 3-7, a blighted node 8, another class's
 * start 9, our ascendancy A1 (start 10, node 11) and another, A2 (node 12), and a loose node 13.
 */
const graph = buildGraph([
  node(0, [1], { kind: "small", classStart: [0] }),
  node(1, [0, 2, 4, 10]),
  node(2, [1, 3]),
  node(3, [2, 5, 7]),
  node(4, [1, 5]),
  node(5, [4, 3]),
  node(7, [3, 9]),
  node(8, [], { blighted: true }),
  node(9, [7], { classStart: [1] }),
  node(10, [1, 11, 12], { kind: "ascendancy-start", ascendancy: "A1" }),
  node(11, [10], { ascendancy: "A1" }),
  node(12, [10], { ascendancy: "A2" }),
  node(13, []),
]);
const setup: Setup = { classIndex: 0, ascendancy: "A1", roots: [0, 10] };
const set = (...ids: number[]) => new Set([0, 10, ...ids]);
const sorted = (ids: Iterable<number>) => [...ids].sort((a, b) => a - b);

describe("pathTo", () => {
  it("finds the shortest way from what is allocated", () => {
    expect(pathTo(graph, set(), setup, 3)).toEqual([1, 2, 3]);
    expect(pathTo(graph, set(1, 2), setup, 7)).toEqual([3, 7]);
    expect(pathTo(graph, set(1), setup, 5)).toEqual([4, 5]);
  });

  it("needs nothing for a node that is already allocated", () => {
    expect(pathTo(graph, set(1, 2), setup, 2)).toEqual([]);
  });

  it("will not allocate blighted nodes, other classes' starts or other ascendancies", () => {
    expect(pathTo(graph, set(), setup, 8)).toBeNull();
    expect(pathTo(graph, set(1, 2, 3, 7), setup, 9)).toBeNull();
    expect(pathTo(graph, set(), setup, 12)).toBeNull();
    expect(pathTo(graph, set(), setup, 11)).toEqual([11]);
  });

  it("does not run a path through a node it may not allocate", () => {
    // 9 links 7 to nothing else, so nothing beyond it is reachable that way either.
    const detour = buildGraph([
      node(0, [1], { classStart: [0] }),
      node(1, [0, 9]),
      node(9, [1, 2], { classStart: [1] }),
      node(2, [9]),
    ]);
    expect(
      pathTo(detour, new Set([0]), { classIndex: 0, ascendancy: null, roots: [0] }, 2),
    ).toBeNull();
  });

  it("gives null for a node nothing connects to, and for an unknown id", () => {
    expect(pathTo(graph, set(), setup, 13)).toBeNull();
    expect(pathTo(graph, set(), setup, 999)).toBeNull();
  });
});

describe("pathTo, from what is connected", () => {
  it("does not hang a path on an island that no root reaches", () => {
    // 13 is allocated but cut off from the roots; nothing may be attached to it.
    const lonely = buildGraph([
      node(0, [1], { classStart: [0] }),
      node(1, [0]),
      node(20, [21]),
      node(21, [20, 22]),
      node(22, [21]),
    ]);
    const only: Setup = { classIndex: 0, ascendancy: null, roots: [0] };
    expect(pathTo(lonely, new Set([0, 20]), only, 22)).toBeNull();
  });

  it("gives the same answer every time when two routes are equally short", () => {
    const first = pathTo(graph, set(), setup, 5);
    for (let i = 0; i < 5; i++) expect(pathTo(graph, set(), setup, 5)).toEqual(first);
  });
});

describe("notAllocatableBecause", () => {
  it("says why, in words", () => {
    expect(notAllocatableBecause(graph, setup, 8)).toMatch(/cannot be allocated/i);
    expect(notAllocatableBecause(graph, setup, 9)).toMatch(/another class/i);
    expect(notAllocatableBecause(graph, setup, 12)).toMatch(/another ascendancy/i);
    expect(notAllocatableBecause(graph, setup, 3)).toBeNull();
    expect(notAllocatableBecause(graph, setup, 13)).toBeNull();
  });
});

describe("release", () => {
  it("removes the node and everything cut off from the roots", () => {
    const result = release(graph, set(1, 2, 3, 7), setup, 2);
    expect(sorted(result.removed)).toEqual([2, 3, 7]);
    expect(sorted(result.allocated)).toEqual([0, 1, 10]);
  });

  it("keeps a node that another way still connects", () => {
    const result = release(graph, set(1, 2, 3, 4, 5), setup, 2);
    expect(result.removed).toEqual([2]);
    expect(sorted(result.allocated)).toEqual([0, 1, 3, 4, 5, 10]);
  });

  it("keeps the ascendancy when main-tree nodes go, since its start is a root", () => {
    const result = release(graph, set(1, 11), setup, 1);
    expect(result.removed).toEqual([1]);
    expect(result.allocated.has(11)).toBe(true);
  });

  it("never removes a root, and ignores a node that is not allocated", () => {
    const start = set(1);
    expect(release(graph, start, setup, 0)).toEqual({ allocated: start, removed: [], heldFor: [] });
    expect(release(graph, start, setup, 10).removed).toEqual([]);
    expect(release(graph, start, setup, 5).removed).toEqual([]);
  });
});

describe("pointsUsed", () => {
  it("counts main-tree and ascendancy nodes, not the roots", () => {
    expect(pointsUsed(graph, set(1, 2, 11), setup)).toEqual({ main: 2, ascendancy: 1 });
    expect(pointsUsed(graph, set(), setup)).toEqual({ main: 0, ascendancy: 0 });
  });
});

describe("connectedFromRoots", () => {
  it("lists the allocated nodes reachable from the roots", () => {
    expect(sorted(connectedFromRoots(graph, new Set([0, 1, 2, 5, 10]), setup))).toEqual([
      0, 1, 2, 10,
    ]);
  });
});

describe("locked branches", () => {
  it("does not remove any node on the only way to a locked one, and says which one needs it", () => {
    for (const id of [1, 2]) {
      const result = release(graph, set(1, 2, 3, 7), setup, id, new Set([3]));
      expect(result.removed).toEqual([]);
      expect(result.heldFor).toEqual([3]);
      expect(sorted(result.allocated)).toEqual([0, 1, 2, 3, 7, 10]);
    }
  });

  it("removes what lies beyond a locked node, or beside its way", () => {
    expect(release(graph, set(1, 2, 3, 7), setup, 7, new Set([3])).removed).toEqual([7]);
    expect(release(graph, set(1, 2, 3, 4), setup, 4, new Set([3])).removed).toEqual([4]);
  });

  it("removes one of two ways to a locked node, but then not the other", () => {
    const first = release(graph, set(1, 2, 3, 4, 5), setup, 2, new Set([3]));
    expect(first.removed).toEqual([2]);
    expect(release(graph, first.allocated, setup, 4, new Set([3])).heldFor).toEqual([3]);
  });

  it("is not held up by a locked node that waits to be unlocked beside the tree", () => {
    // 0-1-2-6, and the locked 3 beside 2 needs 5, which is not allocated.
    const beside = buildGraph([
      node(0, [1], { classStart: [0] }),
      node(1, [0, 2]),
      node(2, [1, 3, 6]),
      node(3, [2], { unlock: { nodes: [5] } }),
      node(5, []),
      node(6, [2]),
    ]);
    const plain: Setup = { classIndex: 0, ascendancy: null, roots: [0] };
    const result = release(beside, new Set([0, 1, 2, 3, 6]), plain, 1, new Set([3]));
    expect(sorted(result.removed)).toEqual([1, 2, 6]);
    expect(sorted(result.allocated)).toEqual([0, 3]);
  });

  it("does not remove a locked node", () => {
    expect(release(graph, new Set([0, 1, 2]), setup, 2, new Set([2])).removed).toEqual([]);
  });

  it("finds the cheapest way to join a branch, not paying for what is allocated", () => {
    // 3 and 5 are allocated but cut off: 4 joins 5, and with it 3.
    expect(pathTo(graph, new Set([0, 1, 3, 5]), setup, 5)).toEqual([4]);
    expect(pathTo(graph, new Set([0, 1, 3, 5]), setup, 7)).toEqual([2, 7]);
  });
});

describe("nodes with conditions", () => {
  const gated = buildGraph([
    node(0, [1, 5], { classStart: [0] }),
    node(1, [0, 2]),
    node(2, [1, 3], { unlock: { nodes: [5] } }),
    node(3, [2]),
    node(4, [0], { unlock: { nodes: [5], ascendancy: "Druid1" } }),
    node(5, [0]),
    node(6, [0, 7], { kind: "mastery" }),
    node(7, [6]),
  ]);
  const plain: Setup = { classIndex: 0, ascendancy: null, roots: [0] };

  it("goes through a node only once what unlocks it is allocated", () => {
    expect(pathTo(gated, new Set([0]), plain, 3)).toBeNull();
    expect(missingUnlocks(gated, new Set([0]), 2)).toEqual([5]);
    expect(pathTo(gated, new Set([0, 5]), plain, 3)).toEqual([1, 2, 3]);
  });

  it("removes what a node unlocked together with it", () => {
    expect(release(gated, new Set([0, 1, 2, 3, 5]), plain, 5).removed).toEqual([2, 3, 5]);
  });

  it("removes what a node unlocked when the way to that node is removed", () => {
    // 0-1-2-3, where 2 needs 5, and 5 hangs from 8.
    const chain = buildGraph([
      node(0, [1, 8], { classStart: [0] }),
      node(1, [0, 2]),
      node(2, [1, 3], { unlock: { nodes: [5] } }),
      node(3, [2]),
      node(8, [0, 5]),
      node(5, [8]),
    ]);
    const all = new Set([0, 1, 2, 3, 5, 8]);
    expect(sorted(release(chain, all, plain, 8).removed)).toEqual([2, 3, 5, 8]);
  });

  it("does not join a cut-off branch through a node that is still to be unlocked", () => {
    expect(pathTo(gated, new Set([0, 1, 2, 3]), plain, 2)).toBeNull();
    expect(pathTo(gated, new Set([0, 1, 2, 3]), plain, 3)).toBeNull();
  });

  it("leaves nodes that nothing joined before alone when another is removed", () => {
    expect(release(graph, set(1, 2, 13), setup, 2).removed).toEqual([2]);
    expect(release(graph, set(1, 2, 13), setup, 13).removed).toEqual([13]);
  });

  it("does not allocate another ascendancy's hidden nodes, nor masteries, nor pass them", () => {
    expect(notAllocatableBecause(gated, plain, 4)).toMatch(/ascendancy/);
    expect(notAllocatableBecause(gated, plain, 6)).toMatch(/cannot be allocated/);
    expect(pathTo(gated, new Set([0]), plain, 7)).toBeNull();
  });
});

describe("setupFor", () => {
  const tree = {
    classes: [
      { name: "Marauder", ascendancies: [{ id: "A1", name: "Warbringer" }] },
      { name: "Ranger", ascendancies: [] },
    ],
    nodes: [
      { id: 0, kind: "small", links: [], classStart: [0] },
      { id: 1, kind: "small", links: [], classStart: [1] },
      { id: 10, kind: "ascendancy-start", links: [], ascendancy: "A1" },
    ],
  };

  it("finds the class start and the ascendancy start", () => {
    expect(setupFor(tree, "Marauder", "Warbringer")).toEqual({
      classIndex: 0,
      ascendancy: "A1",
      roots: [0, 10],
    });
    expect(setupFor(tree, "Ranger", null)).toEqual({ classIndex: 1, ascendancy: null, roots: [1] });
  });

  it("gives null for an unknown class, and ignores an unknown ascendancy", () => {
    expect(setupFor(tree, "Nobody", null)).toBeNull();
    expect(setupFor(tree, null, null)).toBeNull();
    expect(setupFor(tree, "Marauder", "Nothing")?.ascendancy).toBeNull();
  });
});
