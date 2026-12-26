import { describe, expect, it } from "vitest";
import { passiveNeighbours, passiveNode, passiveTree } from "./passive-tree-data";

describe("the passive tree snapshot", () => {
  it("has the tree's nodes and classes", () => {
    expect(passiveTree.nodes.length).toBeGreaterThan(5000);
    expect(passiveTree.classes.map((c) => c.name)).toContain("Shadow");
  });

  it("has a start node for every class", () => {
    const starts = new Set(passiveTree.nodes.flatMap((node) => node.classStart ?? []));
    expect([...starts].sort((a, b) => a - b)).toEqual(passiveTree.classes.map((_, i) => i));
  });

  it("looks a node up and finds its neighbours, which link back", () => {
    const first = passiveTree.nodes[100];
    const node = first ? passiveNode(first.id) : undefined;
    if (!node) throw new Error("no node");
    const neighbours = passiveNeighbours(node.id);

    expect(neighbours.length).toBeGreaterThan(0);
    for (const other of neighbours) expect(other.links).toContain(node.id);
    expect(passiveNode(-1)).toBeUndefined();
    expect(passiveNeighbours(-1)).toEqual([]);
  });

  it("keeps stat text free of the game's tag markup", () => {
    const text = passiveTree.nodes.flatMap((node) => [node.name, ...node.stats]);
    expect(text.filter((line) => /[[\]<>{}]/.test(line))).toEqual([]);
    expect(passiveTree.nodes.flatMap((node) => node.stats).filter((line) => line === "")).toEqual(
      [],
    );
  });

  it("has the Shadow's own version of nodes near its start, as the game shows them", () => {
    const shadow = passiveTree.classes.find((c) => c.name === "Shadow");
    const base = passiveTree.nodes.find((n) => n.name === "Flow State");
    const own = shadow?.overrides?.find((o) => o.node === base?.id);
    expect(own?.name).toBe("Careful Planning");
    expect(own?.stats).toContain("5% increased Skill Speed");
  });

  it("knows which nodes only one ascendancy unlocks", () => {
    const oracle = passiveTree.nodes.filter((n) => !n.ascendancy && n.unlock?.ascendancy);
    expect(oracle.length).toBe(197);
    expect(new Set(oracle.map((n) => n.unlock?.ascendancy))).toEqual(new Set(["Druid1"]));
  });

  it("curves links about a point as far from both ends", () => {
    const curved = passiveTree.nodes.flatMap((n) => (n.curves ?? []).map((c) => [n, c] as const));
    expect(curved.length).toBeGreaterThan(3000);
    for (const [from, [to, x, y]] of curved) {
      const other = passiveNode(to);
      if (!other) throw new Error("no node");
      const a = Math.hypot(from.x - x, from.y - y);
      expect(Math.abs(a - Math.hypot(other.x - x, other.y - y))).toBeLessThan(5);
    }
  });

  it("has no node linked to itself, and its blighted anoint nodes have no links", () => {
    expect(passiveTree.nodes.filter((node) => node.links.includes(node.id))).toEqual([]);
    for (const node of passiveTree.nodes.filter((n) => n.blighted)) expect(node.links).toEqual([]);
  });
});
