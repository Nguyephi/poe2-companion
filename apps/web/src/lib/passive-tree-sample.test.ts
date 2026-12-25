import { readPobBuild } from "@poe2/items";
import { passiveNode, passiveTree } from "@poe2/data/passive-tree";
import { describe, expect, it } from "vitest";
import { SAMPLE_XML } from "@/test/pob";

describe("the passive tree against a real PoB2 build", () => {
  it("has every node the build allocated, except the quest-reward bonuses PoB adds", () => {
    const ids = readPobBuild(SAMPLE_XML).passiveNodeIds;
    const missing = ids.filter((id) => !passiveNode(id));

    expect(ids.length).toBeGreaterThan(20);
    // Head of the Winter Wolf and Gembloom Skull: free quest-reward nodes that PoB2's own tree
    // has and GGG's export leaves out.
    expect(missing).toEqual([34570, 46213]);
  });

  it("links the build's nodes into one tree that reaches its class start", () => {
    const ids = new Set(readPobBuild(SAMPLE_XML).passiveNodeIds.filter((id) => passiveNode(id)));
    const start = passiveTree.nodes.find((node) => node.classStart?.includes(4))!;
    const seen = new Set<number>([start.id]);
    const queue = [start.id];
    while (queue.length > 0) {
      for (const next of passiveNode(queue.pop()!)!.links) {
        if (ids.has(next) && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }

    // Every allocated node is reached from the class start through allocated nodes. The ascendancy
    // is entered through its own start node, which PoB lists too.
    const unreached = [...ids].filter((id) => !seen.has(id));
    expect(unreached.filter((id) => !passiveNode(id)?.ascendancy)).toEqual([]);
  });
});
