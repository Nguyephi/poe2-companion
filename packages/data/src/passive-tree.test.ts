import { describe, expect, it } from "vitest";
import { cleanStat, trimPassiveTree, validatePassiveTree } from "./passive-tree";

const must = <T>(value: T | undefined): T => {
  if (value === undefined) throw new Error("expected a value");
  return value;
};

/** A tiny export in the official shape: a root, two class starts, a chain, an ascendancy. */
const raw = () => ({
  tree: "Default",
  classes: [
    {
      name: "Marauder",
      base_str: 15,
      base_dex: 7,
      base_int: 7,
      ascendancies: [{ id: "Marauder1", name: "Warbringer" }],
    },
    {
      name: "Ranger",
      base_str: 7,
      base_dex: 15,
      base_int: 7,
      ascendancies: [{ id: "Ranger2", name: null }],
    },
  ],
  min_x: 0,
  min_y: 0,
  max_x: 10,
  max_y: 10,
  nodes: {
    root: { group: 0, orbit: 0, orbitIndex: 0, out: ["1", "2"], in: [] },
    "1": {
      id: "start_m",
      skill: 1,
      name: "MARAUDER",
      icon: "x.png",
      stats: [],
      classStartIndex: [0],
      x: 0,
      y: 0,
      out: ["3"],
      in: [],
    },
    "2": {
      id: "start_r",
      skill: 2,
      name: "RANGER",
      icon: "x.png",
      stats: [],
      classStartIndex: [1],
      x: 50,
      y: 0,
      out: [],
      in: [],
    },
    "3": {
      id: "small1",
      skill: 3,
      name: "Life",
      icon: "x.png",
      stats: ["+5 to maximum [Life|Life]"],
      x: 10,
      y: 10,
      out: ["4"],
      in: ["1"],
      grantedStrength: 5,
    },
    "4": {
      id: "notable1",
      skill: 4,
      name: "Big Hit",
      icon: "x.png",
      isNotable: true,
      stats: ["20% increased [Damage]\n10% increased [Melee] Damage"],
      x: 20,
      y: 20,
      out: [],
      in: ["3"],
    },
    "5": {
      id: "AscendancyMarauder1Notable1",
      skill: 5,
      name: "Bring Down",
      icon: "x.png",
      isNotable: true,
      ascendancyId: "Marauder1",
      stats: ["Stuff"],
      x: 90,
      y: 90,
      out: [],
      in: [],
    },
  },
});

describe("cleanStat", () => {
  it("keeps the shown word of a [Key|Shown] tag and unwraps a bare [Word]", () => {
    expect(cleanStat("+5 to maximum [Life|Life] and [EnergyShield|Energy Shield]")).toBe(
      "+5 to maximum Life and Energy Shield",
    );
    expect(cleanStat("10% increased [Melee] Damage")).toBe("10% increased Melee Damage");
    expect(cleanStat("no tags")).toBe("no tags");
  });

  it("unwraps the <underline>{Skill} markup of a granted skill", () => {
    expect(cleanStat("Grants Skill: <underline>{Scapegoat}")).toBe("Grants Skill: Scapegoat");
  });
});

describe("trimPassiveTree", () => {
  it("cleans markup in names too", () => {
    const source = raw();
    source.nodes["3"].name = "[SinisterJewelSockets|Sinister] [Jewel] Socket";
    const tree = trimPassiveTree(source);
    expect(must(tree.nodes.find((node) => node.id === 3)).name).toBe("Sinister Jewel Socket");
  });

  it("drops a node's link to itself and its blank stat lines", () => {
    const source = raw();
    source.nodes["3"].out = ["3", "4"];
    source.nodes["3"].in = ["1", "3"];
    source.nodes["4"].stats = ["First\n\nSecond"];
    const tree = trimPassiveTree(source);
    expect(must(tree.nodes.find((node) => node.id === 3)).links).toEqual([1, 4]);
    expect(must(tree.nodes.find((node) => node.id === 4)).stats).toEqual(["First", "Second"]);
  });

  it("marks nodes that cannot be allocated from the main tree, and hidden links", () => {
    const source = raw();
    Object.assign(source.nodes["4"], { isBlighted: true, hideConnection: true });
    const node = must(trimPassiveTree(source).nodes.find((n) => n.id === 4));
    expect(node.blighted).toBe(true);
    expect(node.hideLinks).toBe(true);
  });

  it("keeps what a viewer draws with: icon, curve centres and mastery art", () => {
    const source = raw();
    Object.assign(source.nodes["3"], {
      icon: "Art/2DArt/SkillIcons/passives/life1.png",
      connections: [
        { to: "4", orbit: 2, orbitX: 15, orbitY: 5 },
        { to: "1", orbit: 0 },
      ],
    });
    Object.assign(source.nodes["4"], {
      isMastery: true,
      activeEffectImage:
        "Art/2DArt/UIImages/InGame/PassiveMastery/MasteryBackgroundGraphic/MasteryLifePattern.png",
    });
    const tree = validatePassiveTree(trimPassiveTree(source));
    const node = must(tree.nodes.find((n) => n.id === 3));
    expect(node.icon).toBe("passives/life1");
    expect(node.curves).toEqual([[4, 15, 5]]);
    expect(must(tree.nodes.find((n) => n.id === 4)).effect).toBe("MasteryLifePattern");
  });

  it("curves the link between neighbours on one orbit around their group's middle", () => {
    const source = raw() as ReturnType<typeof raw> & { groups?: unknown };
    source.groups = { "7": { x: 15, y: 10 } };
    Object.assign(source.nodes["3"], { group: 7, orbit: 2 });
    Object.assign(source.nodes["4"], { group: 7, orbit: 2 });
    const tree = trimPassiveTree(source);
    // Told once, on the node with the lower id.
    expect(must(tree.nodes.find((n) => n.id === 3)).curves).toEqual([[4, 15, 10]]);
    expect(must(tree.nodes.find((n) => n.id === 4)).curves).toBeUndefined();
  });

  it("reads what must be allocated first", () => {
    const source = raw();
    Object.assign(source.nodes["4"], {
      unlockConstraint: { nodes: [5], ascendancy: "Marauder1" },
    });
    const node = must(validatePassiveTree(trimPassiveTree(source)).nodes.find((n) => n.id === 4));
    expect(node.unlock).toEqual({ nodes: [5], ascendancy: "Marauder1" });
  });

  it("gives a class its own version of a node, and where its ascendancy's picture sits", () => {
    const source = raw() as ReturnType<typeof raw> & { skillOverrides?: unknown };
    Object.assign(must(source.classes[0]), { overridePairs: { "3": 900 } });
    Object.assign(must(must(source.classes[0]).ascendancies[0]), { offsetX: -5, offsetY: 6 });
    source.skillOverrides = {
      "900": {
        skill: 900,
        name: "Rage",
        icon: "Art/2DArt/SkillIcons/passives/rage.png",
        isNotable: true,
        grantedStrength: 8,
        stats: ["+3 to maximum [Rage]"],
      },
    };
    const own = must(validatePassiveTree(trimPassiveTree(source)).classes[0]);
    expect(own.overrides).toEqual([
      {
        node: 3,
        name: "Rage",
        icon: "passives/rage",
        kind: "notable",
        stats: ["+3 to maximum Rage"],
        attributes: { str: 8, dex: 0, int: 0 },
      },
    ]);
    expect(own.ascendancies[0]?.offset).toEqual([-5, 6]);
  });

  it("fails loudly on a class node whose text is missing", () => {
    const source = raw();
    Object.assign(must(source.classes[0]), { overridePairs: { "3": 900 } });
    expect(() => trimPassiveTree(source)).toThrow(/900/);
  });

  it("fails loudly when links are not a list", () => {
    const source = raw();
    (source.nodes["3"] as { out: unknown }).out = "4";
    expect(() => trimPassiveTree(source)).toThrow(/links/);
  });

  it("fails loudly on a class with no attributes", () => {
    const source = raw();
    delete (source.classes[0] as { base_str?: number }).base_str;
    expect(() => trimPassiveTree(source)).toThrow(/class/);
  });

  it("drops the root and keeps the nodes by id, with clean stat lines", () => {
    const tree = trimPassiveTree(raw());

    expect(tree.nodes.map((node) => node.id)).toEqual([1, 2, 3, 4, 5]);
    const life = must(tree.nodes.find((node) => node.id === 3));
    expect(life).toMatchObject({ name: "Life", kind: "small", x: 10, y: 10 });
    expect(life.stats).toEqual(["+5 to maximum Life"]);
    expect(life.attributes).toEqual({ str: 5, dex: 0, int: 0 });
  });

  it("splits a node's multi-line stat text into lines", () => {
    const notable = must(trimPassiveTree(raw()).nodes.find((node) => node.id === 4));
    expect(notable.kind).toBe("notable");
    expect(notable.stats).toEqual(["20% increased Damage", "10% increased Melee Damage"]);
  });

  it("joins links both ways, sorted, and drops the root", () => {
    const tree = trimPassiveTree(raw());
    const links = (id: number) => must(tree.nodes.find((node) => node.id === id)).links;

    expect(links(1)).toEqual([3]);
    expect(links(3)).toEqual([1, 4]);
    expect(links(4)).toEqual([3]);
    expect(links(2)).toEqual([]);
  });

  it("marks class starts and ascendancy nodes, and lists classes with ascendancies", () => {
    const tree = trimPassiveTree(raw());

    expect(must(tree.nodes.find((node) => node.id === 1)).classStart).toEqual([0]);
    expect(must(tree.nodes.find((node) => node.id === 5)).ascendancy).toBe("Marauder1");
    expect(tree.classes[0]).toEqual({
      name: "Marauder",
      str: 15,
      dex: 7,
      int: 7,
      ascendancies: [{ id: "Marauder1", name: "Warbringer" }],
    });
    expect(must(tree.classes[1]).ascendancies).toEqual([{ id: "Ranger2", name: null }]);
    // From the nodes, not the export's own (here too small) min and max.
    expect(tree.bounds).toEqual({ minX: 0, minY: 0, maxX: 90, maxY: 90 });
  });

  it("names each kind from the export's flags", () => {
    const source = raw();
    Object.assign(source.nodes, {
      "6": {
        id: "k",
        skill: 6,
        name: "K",
        isKeystone: true,
        stats: ["s"],
        x: 1,
        y: 1,
        out: [],
        in: [],
      },
      "7": {
        id: "m",
        skill: 7,
        name: "M",
        isMastery: true,
        stats: [],
        x: 2,
        y: 2,
        out: [],
        in: [],
      },
      "8": {
        id: "j",
        skill: 8,
        name: "J",
        isJewelSocket: true,
        stats: [],
        x: 3,
        y: 3,
        out: [],
        in: [],
      },
      "9": {
        id: "a",
        skill: 9,
        name: "A",
        isAscendancyStart: true,
        ascendancyId: "Marauder1",
        stats: [],
        x: 4,
        y: 4,
        out: [],
        in: [],
      },
    });
    const kind = (id: number) =>
      must(trimPassiveTree(source).nodes.find((node) => node.id === id)).kind;

    expect([kind(6), kind(7), kind(8), kind(9)]).toEqual([
      "keystone",
      "mastery",
      "socket",
      "ascendancy-start",
    ]);
  });

  it("fails loudly when a link points at a node that is not there", () => {
    const source = raw();
    source.nodes["3"].out = ["999"];
    expect(() => trimPassiveTree(source)).toThrow(/999/);
  });

  it("fails loudly on a node without a position or with a duplicate id", () => {
    const noPosition = raw();
    delete (noPosition.nodes["3"] as { x?: number }).x;
    expect(() => trimPassiveTree(noPosition)).toThrow(/position/);

    const twice = raw();
    twice.nodes["4"].skill = 3;
    expect(() => trimPassiveTree(twice)).toThrow(/twice|key/);
  });
});

describe("validatePassiveTree", () => {
  const good = () => trimPassiveTree(raw());

  it("accepts a trimmed tree", () => {
    expect(validatePassiveTree(JSON.parse(JSON.stringify(good()))).nodes).toHaveLength(5);
  });

  it("rejects asymmetric links, unknown links, bad kinds and out-of-bounds positions", () => {
    const asymmetric = good();
    must(asymmetric.nodes.find((node) => node.id === 4)).links = [];
    expect(() => validatePassiveTree(asymmetric)).toThrow(/link/);

    const unknown = good();
    must(unknown.nodes[0]).links = [77];
    expect(() => validatePassiveTree(unknown)).toThrow(/link/);

    const badKind = good();
    (badKind.nodes[0] as { kind: string }).kind = "huge";
    expect(() => validatePassiveTree(badKind)).toThrow(/kind/);

    const outside = good();
    must(outside.nodes[0]).x = 1e6;
    expect(() => validatePassiveTree(outside)).toThrow(/bounds|position/);
  });

  it("rejects self-links, bad attributes, a non-text ascendancy and unsorted links", () => {
    const self = good();
    must(self.nodes.find((node) => node.id === 3)).links = [3, 4];
    expect(() => validatePassiveTree(self)).toThrow(/itself|link/);

    const attributes = good();
    (must(attributes.nodes.find((node) => node.id === 3)) as { attributes: unknown }).attributes = {
      str: "x",
    };
    expect(() => validatePassiveTree(attributes)).toThrow(/attributes/);

    const ascendancy = good();
    (must(ascendancy.nodes[0]) as { ascendancy: unknown }).ascendancy = 5;
    expect(() => validatePassiveTree(ascendancy)).toThrow(/ascendancy/);

    const unsorted = good();
    must(unsorted.nodes.find((node) => node.id === 3)).links = [4, 1];
    expect(() => validatePassiveTree(unsorted)).toThrow(/sorted|order/);

    const stat = good();
    (must(stat.classes[0]) as { str: number }).str = Number.NaN;
    expect(() => validatePassiveTree(stat)).toThrow(/class/);
  });

  it("rejects a class start that names no class, and a tree with no nodes", () => {
    const badStart = good();
    must(badStart.nodes[0]).classStart = [9];
    expect(() => validatePassiveTree(badStart)).toThrow(/class/);
    expect(() => validatePassiveTree({ classes: [], nodes: [], bounds: {} })).toThrow();
    expect(() => validatePassiveTree(null)).toThrow();
  });
});
