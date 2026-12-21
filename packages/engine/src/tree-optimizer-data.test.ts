import { describe, expect, it } from "vitest";
import { passiveTree } from "@poe2/data/passive-tree";
import { tally } from "./stat-tally";
import { optimizeTree, presetObjective, type OptimizeInput } from "./tree-optimizer";

const tree = passiveTree;
const byId = new Map(tree.nodes.map((node) => [node.id, node]));
const keys = tally(tree.nodes.flatMap((node) => node.stats)).map((row) => row.key);

function shadow(preset: Parameters<typeof presetObjective>[0]): OptimizeInput {
  const classIndex = tree.classes.findIndex((c) => c.name === "Shadow");
  const start = tree.nodes.find((n) => n.classStart?.includes(classIndex));
  const ascStart = tree.nodes.find(
    (n) => n.kind === "ascendancy-start" && n.ascendancy === "Shadow1",
  );
  if (!start || !ascStart) throw new Error("Shadow start not in the snapshot");
  return {
    nodes: tree.nodes,
    roots: [start.id, ascStart.id],
    classIndex,
    ascendancy: "Shadow1",
    objective: presetObjective(preset, keys),
    budget: { main: 123, ascendancy: 8 },
  };
}

describe("optimizeTree on the real tree", () => {
  it("fills a full budget with allowed, connected nodes", () => {
    const input = shadow("elemental-damage");
    const result = optimizeTree(input);
    expect(result.main).toBe(123);
    expect(result.ascendancy).toBe(8);
    expect(result.score).toBeGreaterThan(0);
    const seen = new Set<number>();
    for (const id of result.allocated) {
      const node = byId.get(id);
      expect(node).toBeDefined();
      if (!node) continue;
      if (!input.roots.includes(id)) {
        expect(node.links.some((link) => seen.has(link))).toBe(true);
        expect(node.blighted).toBeUndefined();
        if (node.classStart) expect(node.classStart).toContain(input.classIndex);
        if (node.ascendancy) expect(node.ascendancy).toBe("Shadow1");
      }
      seen.add(id);
    }
  }, 30_000);

  it("gives the same build whatever order the nodes arrive in", () => {
    const input = { ...shadow("critical"), budget: { main: 60, ascendancy: 8 } };
    expect(optimizeTree({ ...input, nodes: [...tree.nodes].reverse() })).toEqual(
      optimizeTree(input),
    );
  }, 30_000);

  it("gives every preset a scored build", () => {
    for (const preset of ["attack-speed", "life-defences", "minions", "critical"] as const) {
      const objective = presetObjective(preset, keys);
      expect(Object.keys(objective).length).toBeGreaterThan(0);
      const result = optimizeTree({ ...shadow(preset), budget: { main: 40, ascendancy: 4 } });
      expect(result.main).toBe(40);
      expect(result.score).toBeGreaterThan(0);
    }
  }, 30_000);
});
