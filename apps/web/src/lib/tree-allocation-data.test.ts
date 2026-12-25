import { readPobBuild } from "@poe2/items";
import { passiveTree } from "@poe2/data/passive-tree";
import { describe, expect, it } from "vitest";
import { SAMPLE_XML } from "@/test/pob";
import {
  buildGraph,
  connectedFromRoots,
  pathTo,
  pointsUsed,
  release,
  setupFor,
} from "./tree-allocation";

const graph = buildGraph(passiveTree.nodes);
const build = readPobBuild(SAMPLE_XML);
const setup = setupFor(passiveTree, build.className, build.ascendancy);
// The two quest-reward nodes PoB adds are not in GGG's export.
const ids = new Set(build.passiveNodeIds.filter((id) => graph.has(id)));

describe("allocation on the real tree, with a real PoB2 build", () => {
  it("finds the sample build's class and ascendancy roots", () => {
    expect(setup).not.toBeNull();
    expect(setup?.ascendancy).toBe("Shadow1");
    expect(setup?.roots).toHaveLength(2);
    for (const root of setup?.roots ?? []) expect(ids.has(root)).toBe(true);
  });

  it("has every node of the build joined to its roots", () => {
    if (!setup) throw new Error("no setup");
    const connected = connectedFromRoots(graph, ids, setup);
    expect([...ids].filter((id) => !connected.has(id))).toEqual([]);
  });

  it("allocates a far node by a path, and one release takes the path away again", () => {
    if (!setup) throw new Error("no setup");
    const far = passiveTree.nodes.find(
      (n) => n.kind === "keystone" && !ids.has(n.id) && pathTo(graph, ids, setup, n.id) !== null,
    );
    if (!far) throw new Error("no reachable keystone");
    const path = pathTo(graph, ids, setup, far.id) ?? [];

    expect(path.length).toBeGreaterThan(1);
    expect(path.at(-1)).toBe(far.id);
    const planned = new Set([...ids, ...path]);
    expect(pointsUsed(graph, planned, setup).main).toBe(
      pointsUsed(graph, ids, setup).main + path.length,
    );

    const undone = release(graph, planned, setup, path[0] as number);
    expect([...undone.allocated].sort()).toEqual([...ids].sort());
    expect(undone.removed.sort()).toEqual([...path].sort());
  });

  it("can reach every node that can be allocated at all, from some class", () => {
    // Every node that is not blighted is on the tree's one connected piece (ascendancies hang off
    // their start nodes, which link into it).
    const seen = new Set<number>();
    const queue = passiveTree.nodes.filter((n) => n.classStart).map((n) => n.id);
    queue.forEach((id) => seen.add(id));
    for (let at = 0; at < queue.length; at++) {
      for (const next of graph.get(queue[at] as number)?.links ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    const lost = passiveTree.nodes.filter((n) => !n.blighted && !seen.has(n.id));
    expect(lost.map((n) => n.name)).toEqual([]);
  });
});
