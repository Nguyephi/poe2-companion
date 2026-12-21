import { describe, expect, it } from "vitest";
import { buildIndex } from "./tree-index";

const nodes = [
  { id: 1, x: 0, y: 0 },
  { id: 2, x: 100, y: 0 },
  { id: 3, x: 10_000, y: -10_000 },
  { id: 4, x: -5_000, y: 7_000 },
];

describe("tree index", () => {
  const index = buildIndex(nodes);

  it("finds the nearest node within the radius", () => {
    expect(index.nearest(30, 5, 50)).toBe(1);
    expect(index.nearest(80, 0, 50)).toBe(2);
    expect(index.nearest(10_005, -9_990, 20)).toBe(3);
    expect(index.nearest(-5_000, 7_001, 5)).toBe(4);
  });

  it("finds nothing when no node is near", () => {
    expect(index.nearest(500, 500, 50)).toBeNull();
    expect(index.nearest(0, 0, 0)).toBe(1);
  });

  it("looks across cell borders", () => {
    const edge = buildIndex([
      { id: 1, x: 499, y: 0 },
      { id: 2, x: 501, y: 0 },
    ]);
    expect(edge.nearest(500.4, 0, 10)).toBe(2);
    expect(edge.nearest(499.6, 0, 10)).toBe(1);
  });

  it("lets a big node be hit anywhere on it, not only near its centre", () => {
    const big = buildIndex([
      { id: 1, x: 0, y: 0, reach: 70 },
      { id: 2, x: 5000, y: 0 },
    ]);
    expect(big.nearest(60, 0, 10)).toBe(1);
    expect(big.nearest(80, 0, 10)).toBeNull();
    expect(big.nearest(5000, 0, 10)).toBe(2);
  });

  it("works with no nodes", () => {
    expect(buildIndex([]).nearest(0, 0, 100)).toBeNull();
  });
});
