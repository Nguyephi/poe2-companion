import { passiveTree } from "@poe2/data/passive-tree";
import { describe, expect, it } from "vitest";
import { layoutTree } from "./tree-layout";

interface Node {
  id: number;
  kind: string;
  x: number;
  y: number;
  links: number[];
  ascendancy?: string;
  curves?: [number, number, number][];
  unlock?: { ascendancy?: string };
  blighted?: true;
}
const node = (id: number, x: number, y: number, links: number[], ascendancy?: string): Node => ({
  id,
  kind: id === 10 ? "ascendancy-start" : "small",
  x,
  y,
  links,
  ...(ascendancy ? { ascendancy } : {}),
});
const nodes: Node[] = [
  node(1, 0, -1500, [2, 10]),
  node(2, 100, -1600, [1]),
  {
    ...node(10, 9000, 9000, [1, 11], "A"),
    curves: [[11, 9100, 9000]],
  },
  node(11, 9200, 9000, [10], "A"),
  node(20, -9000, 0, [], "B"),
  { ...node(30, 50, 50, []), unlock: { ascendancy: "B" } },
  { ...node(40, 60, 60, []), blighted: true },
];

describe("layoutTree", () => {
  it("leaves out every ascendancy until one is chosen, and what can never be allocated", () => {
    expect(layoutTree(nodes, null).nodes.map((n) => n.id)).toEqual([1, 2]);
  });

  it("moves the chosen ascendancy, curves too, so that its picture is in the middle", () => {
    const own = layoutTree(nodes, "A", [-1000, 500]).nodes.filter((n) => n.ascendancy);
    expect(own.map((n) => [n.id, n.x, n.y])).toEqual([
      [10, 1000, -500],
      [11, 1200, -500],
    ]);
    expect(own[0]?.curves).toEqual([[11, 1100, -500]]);
  });

  it("shows nodes an ascendancy unlocks only with that ascendancy", () => {
    expect(layoutTree(nodes, "A").nodes.some((n) => n.id === 30)).toBe(false);
    expect(layoutTree(nodes, "B").nodes.some((n) => n.id === 30)).toBe(true);
  });

  it("draws no line from the ascendancy out to the main tree", () => {
    const byId = new Map(layoutTree(nodes, "A").nodes.map((n) => [n.id, n]));
    expect(byId.get(10)!.links).toEqual([11]);
    expect(byId.get(1)!.links).toEqual([2]);
  });

  it("puts every ascendancy of the real tree inside the ring of class starts", () => {
    for (const c of passiveTree.classes) {
      for (const { id, name, offset } of c.ascendancies) {
        const own = layoutTree(passiveTree.nodes, id, offset).nodes.filter((n) => n.ascendancy);
        if (!name || own.length === 0) continue;
        const furthest = Math.max(...own.map((n) => Math.hypot(n.x, n.y)));
        expect(furthest, name).toBeLessThan(1500);
      }
    }
  });
});
