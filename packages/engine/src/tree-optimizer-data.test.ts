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

describe("presetObjective on the real tree's keys", () => {
  const presets = [
    "attack-speed",
    "elemental-damage",
    "life-defences",
    "minions",
    "critical",
  ] as const;
  const objectives = Object.fromEntries(presets.map((p) => [p, presetObjective(p, keys)]));
  const weighted = (key: string) => presets.filter((p) => objectives[p]?.[key] !== undefined);

  it("weights no drawback, event, flat amount, condition or someone else's line", () => {
    const never = [
      "+# to Armour while Frozen",
      "+# to Armour for each Connected Notable Passive Skill Allocated",
      "+# to maximum Life",
      "Recover #% of maximum Life when you Heavy Stun a Rare or Unique Enemy",
      "Cursed Enemies killed by you, or by Allies in your Presence, have a #% chance to explode, dealing a quarter of their maximum Life as Chaos damage",
      "Regenerate Mana equal to #% of maximum Life per second",
      "Shades have #% increased maximum Life",
      "Lose #% of maximum Life and Energy Shield when you use a Chaos Skill",
      "+#% to Critical Hit Chance of Herald Skills",
      "+#% to Thorns Critical Hit Chance",
      "#% increased Ballista Critical Damage Bonus",
      "Hazards gain #% Critical Damage Bonus per second while armed, up to 100%",
      "Attacks used by Ballistas have #% increased Attack Speed",
      "Attacks used by Totems have #% increased Attack Speed",
      "Enemies Frozen by you take #% increased Cold Damage",
      "#% of Physical Damage taken as Fire Damage",
      "Hits against you have #% increased Critical Damage Bonus",
      "Minions deal #% increased Damage if you've Hit Recently",
    ];
    for (const key of never) {
      expect(keys).toContain(key);
      expect(weighted(key)).toEqual([]);
    }
  });

  it("weights someone else's lines only in the minions preset", () => {
    for (const key of [
      "Minions have #% increased Attack Speed",
      "Minions have #% increased maximum Life",
      "Companions have #% increased Attack Speed",
    ]) {
      expect(keys).toContain(key);
      expect(weighted(key)).toEqual(["minions"]);
    }
  });

  it("weights the plain lines each preset is for", () => {
    const expected: [string, (typeof presets)[number]][] = [
      ["#% increased Attack Speed", "attack-speed"],
      ["#% increased Skill Speed", "attack-speed"],
      ["#% increased Fire Damage", "elemental-damage"],
      ["Gain #% of Damage as Extra Cold Damage", "elemental-damage"],
      ["Damage Penetrates #% Lightning Resistance", "elemental-damage"],
      ["#% increased maximum Life", "life-defences"],
      ["+#% to all Elemental Resistances", "life-defences"],
      ["#% increased Armour", "life-defences"],
      ["Minions deal #% increased Damage", "minions"],
      ["#% increased Critical Hit Chance", "critical"],
      ["#% increased Critical Damage Bonus", "critical"],
    ];
    for (const [key, preset] of expected) {
      expect(keys).toContain(key);
      expect(weighted(key)).toEqual([preset]);
    }
  });
});
