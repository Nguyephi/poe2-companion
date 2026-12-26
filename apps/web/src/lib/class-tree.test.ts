import { passiveTree } from "@poe2/data/passive-tree";
import { describe, expect, it } from "vitest";
import { nodesFor } from "./class-tree";

const flow = passiveTree.nodes.find((n) => n.name === "Flow State")!;
const seenBy = (className: string | null) =>
  nodesFor(passiveTree, className).find((n) => n.id === flow.id)!;

describe("nodesFor", () => {
  it("gives a class its own version of a node, in the same place with the same links", () => {
    const own = seenBy("Shadow");
    expect(own.name).toBe("Careful Planning");
    expect(own.stats).toContain("5% increased Skill Speed");
    expect(own.links).toEqual(flow.links);
    expect([own.x, own.y]).toEqual([flow.x, flow.y]);
  });

  it("does not give one class's version to another", () => {
    expect(seenBy("Monk").name).not.toBe("Careful Planning");
    expect(seenBy("Witch")).toEqual(flow);
    expect(nodesFor(passiveTree, null)).toBe(passiveTree.nodes);
  });
});
