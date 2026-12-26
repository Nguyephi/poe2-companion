import { describe, expect, it } from "vitest";
import { tally } from "./stat-tally";
import {
  optimizeTree,
  presetObjective,
  scoreAllocation,
  type OptimizeInput,
  type OptimizeResult,
  type OptimizerNode,
} from "./tree-optimizer";

const FIRE = "#% increased Fire Damage";
const fire = (n: number) => [n < 0 ? `${-n}% reduced Fire Damage` : `${n}% increased Fire Damage`];

/** Nodes from a list of edges; links are filled in both ways. */
function graph(
  specs: Record<number, Partial<Omit<OptimizerNode, "id" | "links">>>,
  edges: [number, number][],
): OptimizerNode[] {
  const links = new Map<number, number[]>();
  for (const [a, b] of edges) {
    links.set(a, [...(links.get(a) ?? []), b]);
    links.set(b, [...(links.get(b) ?? []), a]);
  }
  const ids = new Set([...Object.keys(specs).map(Number), ...links.keys()]);
  return [...ids].map((id) => ({
    id,
    kind: "small",
    stats: [],
    ...specs[id],
    links: links.get(id) ?? [],
  }));
}

const base = (nodes: OptimizerNode[], extra: Partial<OptimizeInput> = {}): OptimizeInput => ({
  nodes,
  roots: [1],
  classIndex: 0,
  ascendancy: null,
  objective: { [FIRE]: 1 },
  budget: { main: 2, ascendancy: 0 },
  ...extra,
});

/** Every allocated node after the roots links to one listed before it. */
function expectConnected(nodes: readonly OptimizerNode[], result: OptimizeResult, roots: number[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const seen = new Set<number>();
  for (const id of result.allocated) {
    if (!roots.includes(id)) {
      const links = byId.get(id)?.links ?? [];
      expect(links.some((l) => seen.has(l))).toBe(true);
    }
    seen.add(id);
  }
  expect(new Set(result.allocated).size).toBe(result.allocated.length);
  for (const root of roots) expect(seen.has(root)).toBe(true);
}

/** A tree with a deterministic pseudo-random shape and values. */
function bigGraph(size: number, seed = 7): OptimizerNode[] {
  let state = seed;
  const next = () => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    return state / 2 ** 32;
  };
  const edges: [number, number][] = [];
  for (let id = 2; id <= size; id++) edges.push([id, 1 + Math.floor(next() * (id - 1))]);
  for (let extra = 0; extra < size / 4; extra++) {
    const a = 1 + Math.floor(next() * size);
    const b = 1 + Math.floor(next() * size);
    if (a !== b) edges.push([a, b]);
  }
  const specs: Record<number, Partial<OptimizerNode>> = {};
  for (let id = 2; id <= size; id++) {
    const roll = next();
    specs[id] = {
      stats:
        roll < 0.3
          ? fire(Math.floor(next() * 30))
          : roll < 0.4
            ? [`${Math.floor(next() * 20)}% reduced Fire Damage`]
            : roll < 0.5
              ? ["10% increased Cold Damage"]
              : [],
    };
  }
  return graph(specs, edges);
}

describe("scoreAllocation", () => {
  it("matches the tally: weight times the summed first value, more counts 1.5 times", () => {
    const nodes = graph(
      {
        1: { stats: ["10% increased Fire Damage", "Adds 2 to 4 Fire Damage"] },
        2: { stats: ["5% reduced Fire Damage", "10% more Fire Damage"] },
        3: { stats: ["+5 to any Attribute", "+10 to maximum Life"] },
      },
      [],
    );
    const objective = {
      [FIRE]: 2,
      "Adds # to # Fire Damage": 1,
      "#% more Fire Damage": 1,
      "+# to any Attribute": 100,
      "+# to maximum Life": -1,
    };
    const rows = tally(nodes.flatMap((n) => n.stats));
    expect(rows.find((r) => r.key === FIRE)?.values).toEqual([5]);
    // 2 × 5 + 1 × 2 (first value only) + 1.5 × 10 + 0 (a choice) - 10
    expect(scoreAllocation(nodes, [1, 2, 3], objective)).toBe(10 + 2 + 15 + 0 - 10);
  });

  it("counts each node once and ignores unknown ids and missing keys", () => {
    const nodes = graph({ 1: { stats: fire(10) } }, []);
    expect(scoreAllocation(nodes, [1, 1, 99], { [FIRE]: 1, other: 5 })).toBe(10);
    expect(scoreAllocation(nodes, [1], {})).toBe(0);
  });
});

describe("optimizeTree", () => {
  it("finds the known best set on a small tree", () => {
    // 1 - 2 - 3, 1 - 4 - 5. With 2 points: {2,3} = 60, {4,5} = 21, {2,4} = 30.
    const nodes = graph(
      {
        2: { stats: fire(10) },
        3: { stats: fire(50) },
        4: { stats: fire(20) },
        5: { stats: fire(1) },
      },
      [
        [1, 2],
        [2, 3],
        [1, 4],
        [4, 5],
      ],
    );
    const result = optimizeTree(base(nodes));
    expect(new Set(result.allocated)).toEqual(new Set([1, 2, 3]));
    expect(result.score).toBe(60);
    expect(result.main).toBe(2);
    expect(result.ascendancy).toBe(0);
    expect(result.allocated[0]).toBe(1);
  });

  it("beats plain greedy where the best first step is a trap", () => {
    // 3 points. Greedy takes 2 (10 for 1 point), then 5-6 (16): 26.
    // The search finds 7-8-9 (27).
    const nodes = graph(
      { 2: { stats: fire(10) }, 6: { stats: fire(16) }, 9: { stats: fire(27) } },
      [
        [1, 2],
        [2, 3],
        [3, 4],
        [1, 5],
        [5, 6],
        [1, 7],
        [7, 8],
        [8, 9],
      ],
    );
    const input = base(nodes, { budget: { main: 3, ascendancy: 0 } });
    expect(optimizeTree({ ...input, effort: 1 }).score).toBe(26);
    const result = optimizeTree(input);
    expect(result.score).toBe(27);
    expect(new Set(result.allocated)).toEqual(new Set([1, 7, 8, 9]));
  });

  it("spends exactly the budget, and stops only when nothing is left to take", () => {
    const nodes = bigGraph(60);
    const result = optimizeTree(base(nodes, { budget: { main: 17, ascendancy: 0 } }));
    expect(result.main).toBe(17);
    expect(result.allocated).toHaveLength(18);
    expectConnected(nodes, result, [1]);

    const small = graph({}, [
      [1, 2],
      [2, 3],
      [1, 4],
    ]);
    const all = optimizeTree(base(small, { budget: { main: 10, ascendancy: 0 } }));
    expect(all.main).toBe(3);
    expect(new Set(all.allocated)).toEqual(new Set([1, 2, 3, 4]));
  });

  it("keeps the result joined to the roots, in an order where each node follows a neighbour", () => {
    const nodes = bigGraph(300, 11);
    const result = optimizeTree(base(nodes, { budget: { main: 40, ascendancy: 0 } }));
    expect(result.main).toBe(40);
    expectConnected(nodes, result, [1]);
  });

  it("never takes blighted nodes, other class starts or other ascendancies", () => {
    const big = fire(1000);
    const nodes = graph(
      {
        1: { classStart: [0] },
        2: { stats: big, blighted: true },
        3: { stats: big, classStart: [1] },
        4: { stats: big },
        20: { kind: "ascendancy-start", ascendancy: "A1" },
        21: { stats: fire(1), ascendancy: "A1" },
        22: { stats: fire(1), ascendancy: "A1" },
        23: { stats: fire(1), ascendancy: "A1" },
        30: { kind: "ascendancy-start", ascendancy: "B1" },
        31: { stats: big, ascendancy: "B1" },
        10: {},
        11: {},
        12: {},
      },
      [
        [1, 2],
        [2, 4], // 4 is only reachable through the blighted node...
        [1, 3],
        [3, 4], // ...or through another class's start.
        [1, 10],
        [10, 11],
        [11, 12],
        [1, 20],
        [20, 21],
        [21, 22],
        [22, 23],
        [1, 30],
        [30, 31],
      ],
    );
    const result = optimizeTree(
      base(nodes, {
        roots: [1, 20],
        ascendancy: "A1",
        budget: { main: 3, ascendancy: 2 },
      }),
    );
    expect(new Set(result.allocated)).toEqual(new Set([1, 20, 10, 11, 12, 21, 22]));
    expect(result.main).toBe(3);
    expect(result.ascendancy).toBe(2);
    expectConnected(nodes, result, [1, 20]);
  });

  it("spends no ascendancy points without an ascendancy, and no main points on one", () => {
    const nodes = graph(
      {
        20: { kind: "ascendancy-start", ascendancy: "A1" },
        21: { stats: fire(100), ascendancy: "A1" },
        2: { stats: fire(1) },
      },
      [
        [1, 20],
        [20, 21],
        [1, 2],
        [2, 3],
      ],
    );
    const none = optimizeTree(base(nodes, { budget: { main: 5, ascendancy: 3 } }));
    expect(none.ascendancy).toBe(0);
    expect(new Set(none.allocated)).toEqual(new Set([1, 2, 3]));
    const withAsc = optimizeTree(
      base(nodes, { roots: [1, 20], ascendancy: "A1", budget: { main: 0, ascendancy: 3 } }),
    );
    expect(new Set(withAsc.allocated)).toEqual(new Set([1, 20, 21]));
    expect(withAsc.main).toBe(0);
    expect(withAsc.ascendancy).toBe(1);
  });

  it("keeps pinned nodes and their paths, counted against the budget", () => {
    const nodes = graph({ 2: { stats: fire(50) }, 7: { stats: fire(-5) } }, [
      [1, 2],
      [1, 4],
      [4, 5],
      [5, 6],
      [6, 7],
    ]);
    const result = optimizeTree(base(nodes, { pinned: [7], budget: { main: 5, ascendancy: 0 } }));
    expect(new Set(result.allocated)).toEqual(new Set([1, 2, 4, 5, 6, 7]));
    expect(result.main).toBe(5);
    expectConnected(nodes, result, [1]);
  });

  it("returns only the pinned set when it alone is over the budget", () => {
    const nodes = graph({ 2: { stats: fire(50) } }, [
      [1, 2],
      [1, 4],
      [4, 5],
      [5, 6],
    ]);
    const result = optimizeTree(base(nodes, { pinned: [6], budget: { main: 1, ascendancy: 0 } }));
    expect(new Set(result.allocated)).toEqual(new Set([1, 4, 5, 6]));
    expect(result.main).toBe(3);
  });

  it("gives the same result whatever order the nodes and links arrive in", () => {
    const nodes = bigGraph(400, 3);
    const input = base(nodes, { budget: { main: 35, ascendancy: 0 } });
    const first = optimizeTree(input);
    const reversed = optimizeTree({
      ...input,
      nodes: [...nodes].reverse().map((n) => ({ ...n, links: [...n.links].reverse() })),
    });
    let state = 99;
    const shuffled = [...nodes];
    for (let i = shuffled.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = state % (i + 1);
      [shuffled[i], shuffled[j]] = [shuffled[j] as OptimizerNode, shuffled[i] as OptimizerNode];
    }
    const mixed = optimizeTree({ ...input, nodes: shuffled });
    expect(reversed).toEqual(first);
    expect(mixed).toEqual(first);
    expect(optimizeTree(input)).toEqual(first);
  });

  it("still fills the budget when every weight is zero", () => {
    const nodes = bigGraph(80, 5);
    const result = optimizeTree(
      base(nodes, { objective: {}, budget: { main: 12, ascendancy: 0 } }),
    );
    expect(result.main).toBe(12);
    expect(result.score).toBe(0);
    expectConnected(nodes, result, [1]);
  });

  it("avoids penalised nodes, but crosses one when what lies past it is worth more", () => {
    const nodes = graph(
      {
        2: { stats: fire(-50) },
        3: { stats: fire(0) },
        5: { stats: fire(-5) },
        6: { stats: fire(40) },
      },
      [
        [1, 2],
        [1, 3],
        [1, 5],
        [5, 6],
      ],
    );
    expect(
      new Set(optimizeTree(base(nodes, { budget: { main: 1, ascendancy: 0 } })).allocated),
    ).toEqual(new Set([1, 3]));
    const two = optimizeTree(base(nodes, { budget: { main: 2, ascendancy: 0 } }));
    expect(new Set(two.allocated)).toEqual(new Set([1, 5, 6]));
    expect(two.score).toBe(35);
  });

  it("reports the score of what it allocated", () => {
    const nodes = bigGraph(200, 9);
    const input = base(nodes, { budget: { main: 25, ascendancy: 0 } });
    const result = optimizeTree(input);
    expect(result.score).toBe(scoreAllocation(nodes, result.allocated, input.objective));
    expect(result.score).toBeGreaterThan(0);
  });
});

describe("optimizeTree local improvement", () => {
  it("fixes a greedy pick that only a later swap shows to be worse", () => {
    // 3 points. Greedy growth takes 2 (ratio 10) before 3-4 (ratio 9): 10 + 18 = 28. Node 5 (11)
    // only becomes one step away once 4 is in, so only the swap (drop 2, regrow 1) finds
    // {3, 4, 5} = 29. With effort 1 there is no beam, so the swap is the only way there.
    const nodes = graph(
      { 2: { stats: fire(10) }, 4: { stats: fire(18) }, 5: { stats: fire(11) } },
      [
        [1, 2],
        [1, 3],
        [3, 4],
        [4, 5],
      ],
    );
    const result = optimizeTree(base(nodes, { budget: { main: 3, ascendancy: 0 }, effort: 1 }));
    expect(new Set(result.allocated)).toEqual(new Set([1, 3, 4, 5]));
    expect(result.score).toBe(29);
  });

  it("never scores below effort 1 at any effort", () => {
    for (const seed of [2, 4, 6, 8]) {
      const input = base(bigGraph(250, seed), { budget: { main: 30, ascendancy: 0 } });
      const greedy = optimizeTree({ ...input, effort: 1 }).score;
      for (const effort of [2, 4, 8]) {
        expect(optimizeTree({ ...input, effort }).score).toBeGreaterThanOrEqual(greedy);
      }
    }
  });
});

describe("optimizeTree odd inputs", () => {
  const nodes = bigGraph(120, 13);
  const input = base(nodes, { budget: { main: 10, ascendancy: 0 } });

  it("clamps effort: 0 and -1 act as 1, NaN as the default 4, 65 as 64", () => {
    expect(optimizeTree({ ...input, effort: 0 })).toEqual(optimizeTree({ ...input, effort: 1 }));
    expect(optimizeTree({ ...input, effort: -1 })).toEqual(optimizeTree({ ...input, effort: 1 }));
    expect(optimizeTree({ ...input, effort: Number.NaN })).toEqual(optimizeTree(input));
    expect(optimizeTree({ ...input, effort: 65 })).toEqual(optimizeTree({ ...input, effort: 64 }));
  });

  it("spends nothing for a NaN or negative budget, and everything for an endless one", () => {
    const none = { allocated: [1], main: 0, ascendancy: 0 };
    expect(optimizeTree({ ...input, budget: { main: Number.NaN, ascendancy: 0 } })).toMatchObject(
      none,
    );
    expect(optimizeTree({ ...input, budget: { main: -5, ascendancy: -1 } })).toMatchObject(none);
    for (const main of [Number.POSITIVE_INFINITY, 1e9]) {
      const all = optimizeTree({ ...input, budget: { main, ascendancy: 0 } });
      expect(all.main).toBe(119);
      expectConnected(nodes, all, [1]);
    }
  });

  it("allocates nothing without roots", () => {
    expect(optimizeTree({ ...input, roots: [] })).toEqual({
      allocated: [],
      score: 0,
      main: 0,
      ascendancy: 0,
    });
  });
});

describe("presetObjective", () => {
  const keys = [
    "#% increased Attack Speed",
    "#% increased Attack Speed with Daggers",
    "#% increased Attack Speed while Dual Wielding",
    "#% increased Skill Speed",
    "#% increased Cast Speed",
    "Attacks used by Ballistas have #% increased Attack Speed",
    "Minions have #% increased Attack and Cast Speed",
    "#% increased Fire Damage",
    "Gain #% of Damage as Extra Lightning Damage",
    "Damage Penetrates #% Cold Resistance",
    "+#% of Armour also applies to Fire Damage",
    "Companions gain #% Damage as Extra Cold Damage",
    "#% increased maximum Life",
    "+# to maximum Life",
    "Lose #% of maximum Life and Energy Shield when you use a Chaos Skill",
    "#% increased Evasion Rating",
    "+# to Armour while Frozen",
    "+#% to Fire Resistance",
    "Minions deal #% increased Damage",
    "Minions deal #% increased Damage if you've Hit Recently",
    "#% increased Critical Hit Chance",
    "#% increased Critical Damage Bonus with Bows",
    "+#% to Critical Hit Chance of Herald Skills",
    "Hits against you have #% increased Critical Damage Bonus",
  ];

  it("weights a key only when its whole form matches, not just a keyword", () => {
    expect(presetObjective("attack-speed", keys)).toEqual({
      "#% increased Attack Speed": 1,
      "#% increased Attack Speed with Daggers": 0.5,
      "#% increased Skill Speed": 1,
    });
    expect(presetObjective("elemental-damage", keys)).toEqual({
      "#% increased Fire Damage": 1,
      "Gain #% of Damage as Extra Lightning Damage": 1,
      "Damage Penetrates #% Cold Resistance": 1,
    });
    expect(presetObjective("life-defences", keys)).toEqual({
      "#% increased maximum Life": 1,
      "#% increased Evasion Rating": 0.5,
      "+#% to Fire Resistance": 1,
    });
    expect(presetObjective("minions", keys)).toEqual({
      "Minions have #% increased Attack and Cast Speed": 1,
      "Companions gain #% Damage as Extra Cold Damage": 1,
      "Minions deal #% increased Damage": 1,
    });
    expect(presetObjective("critical", keys)).toEqual({
      "#% increased Critical Hit Chance": 1,
      "#% increased Critical Damage Bonus with Bows": 0.5,
    });
  });
});
