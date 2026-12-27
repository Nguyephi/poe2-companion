import { describe, expect, it } from "vitest";
import { countByTerm, matchesQuery, searchNodes, termsOf, type SearchNode } from "./tree-search";

const node = (
  id: number,
  name: string,
  kind: SearchNode["kind"],
  stats: string[] = [],
): SearchNode => ({ id, name, kind, stats });

const nodes = [
  node(1, "Life Regeneration", "small", ["10% increased Life Regeneration Rate"]),
  node(2, "Zealot's Oath", "keystone", ["Energy Shield does not Recharge"]),
  node(3, "Heart of the Warrior", "notable", ["+25 to maximum Life", "10% increased Armour"]),
  node(4, "Lightning Mastery", "mastery", []),
  node(5, "Arcane Surge", "notable", ["Gain Arcane Surge on Hit with Lightning Damage"]),
  node(6, "Lightning Damage", "small", ["12% increased Lightning Damage"]),
];

const ids = (query: string) => searchNodes(nodes, query).map((n) => n.id);

describe("tree search", () => {
  it("matches nothing for an empty or blank query", () => {
    expect(ids("")).toEqual([]);
    expect(ids("   ")).toEqual([]);
  });

  it("matches the name or any stat line, ignoring case", () => {
    expect(ids("LIGHTNING")).toEqual([5, 6]);
    expect(ids("maximum life")).toEqual([3]);
  });

  it("needs every word, in any order and any line", () => {
    expect(ids("armour life")).toEqual([3]);
    expect(ids("lightning surge")).toEqual([5]);
    expect(ids("lightning zealot")).toEqual([]);
  });

  it("lists keystones, then notables, sockets and small nodes, by name; masteries give nothing", () => {
    expect(ids("e")).toEqual([2, 5, 3, 1, 6]);
  });

  it("finds nodes with any of the stats between commas", () => {
    expect(ids("maximum life, lightning damage")).toEqual([5, 3, 6]);
    expect(ids(" , maximum life,, ")).toEqual([3]);
    expect(ids(",")).toEqual([]);
  });

  it("reads the stats asked for once each", () => {
    expect(termsOf("Life,  attack   speed , life")).toEqual(["Life", "attack speed"]);
  });

  it("counts the nodes for each stat; a node may count for two", () => {
    const query = "armour, life, fire";
    expect(countByTerm(searchNodes(nodes, query), query)).toEqual([
      { term: "armour", count: 1 },
      { term: "life", count: 2 },
      { term: "fire", count: 0 },
    ]);
  });

  it("tells whether a text has any of the stats, and an empty query leaves nothing out", () => {
    expect(matchesQuery("10% increased Attack Speed", "life, speed attack")).toBe(true);
    expect(matchesQuery("10% increased Attack Speed", "life")).toBe(false);
    expect(matchesQuery("anything", " , ")).toBe(true);
  });

  it("treats the query as plain text, not a pattern", () => {
    expect(ids("(")).toEqual([]);
    expect(ids("+25")).toEqual([3]);
    expect(ids(".*")).toEqual([]);
  });
});
