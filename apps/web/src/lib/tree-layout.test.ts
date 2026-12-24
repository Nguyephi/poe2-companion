import { describe, expect, it } from "vitest";
import { layoutTree } from "./tree-layout";

const node = (id: number, x: number, y: number, links: number[], ascendancy?: string) => ({
  id,
  x,
  y,
  links,
  ...(ascendancy ? { ascendancy } : {}),
});
const nodes = [
  node(1, 0, -1500, [2, 10]),
  node(2, 100, -1600, [1]),
  node(10, 9000, 9000, [1, 11], "A"),
  node(11, 12000, 9000, [10], "A"),
  node(20, -9000, 0, [], "B"),
];

describe("layoutTree", () => {
  it("leaves out every ascendancy until one is chosen", () => {
    expect(layoutTree(nodes, null).nodes.map((n) => n.id)).toEqual([1, 2]);
  });

  it("brings the chosen ascendancy into the middle, small enough to fit there", () => {
    const shown = layoutTree(nodes, "A");
    const own = shown.nodes.filter((n) => n.ascendancy);
    expect(own.map((n) => n.id)).toEqual([10, 11]);
    expect((own[0]!.x + own[1]!.x) / 2).toBeCloseTo(0);
    expect(own[1]!.x - own[0]!.x).toBeLessThanOrEqual(2000);
    expect(shown.top).toBeLessThanOrEqual(own[0]!.y);
  });

  it("draws no line from the ascendancy out to the main tree", () => {
    const byId = new Map(layoutTree(nodes, "A").nodes.map((n) => [n.id, n]));
    expect(byId.get(10)!.links).toEqual([11]);
    expect(byId.get(1)!.links).toEqual([2]);
  });
});
