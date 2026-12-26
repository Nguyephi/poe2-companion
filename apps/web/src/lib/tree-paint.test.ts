import { describe, expect, it } from "vitest";
import { paintTree, type PaintNode } from "./tree-paint";

/** A 2D context that only writes down what it was asked to draw. */
function recorder() {
  const calls: {
    op: string;
    fill?: unknown;
    stroke?: unknown;
    alpha?: unknown;
    args: unknown[];
  }[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push({
          op: key,
          fill: target.fillStyle,
          stroke: target.strokeStyle,
          alpha: target.globalAlpha,
          args,
        });
      };
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const node = (id: number, x: number, y: number, extra: Partial<PaintNode> = {}): PaintNode => ({
  id,
  name: `Node ${id}`,
  kind: "small",
  x,
  y,
  links: [],
  ...extra,
});

const nodes = [
  node(1, 0, 0, { links: [2] }),
  node(2, 100, 0, { links: [1, 3] }),
  node(3, 200, 0, { links: [2], hideLinks: true }),
  node(4, 9_000_000, 0, { kind: "keystone" }),
];
const base = {
  nodes,
  byId: new Map(nodes.map((n) => [n.id, n])),
  view: { x: 100, y: 100, scale: 1 },
  size: { width: 400, height: 300 },
  dpr: 2,
  allocated: new Set<number>(),
  matches: null,
  selectedId: null,
  hoveredId: null,
};

const count = (calls: { op: string }[], op: string) => calls.filter((c) => c.op === op).length;

/** The rings drawn around a node at a place on the screen, by colour. */
const ringsAt = (calls: ReturnType<typeof recorder>["calls"], x: number) =>
  calls.flatMap((call, at) =>
    call.op === "arc" && call.args[0] === x && calls[at + 1]?.op === "stroke"
      ? [String(calls[at + 1]?.stroke)]
      : [],
  );

describe("a stat's nodes", () => {
  it("rings the allocated ones in gold and the others in green", () => {
    const { ctx, calls } = recorder();
    paintTree(ctx, {
      ...base,
      allocated: new Set([1]),
      matches: new Set([1, 2]),
      giving: new Set([1]),
    });
    expect(ringsAt(calls, 100)).toContain("#ffd76a");
    expect(ringsAt(calls, 100)).not.toContain("#6fcf7f");
    expect(ringsAt(calls, 200)).toContain("#6fcf7f");
    expect(ringsAt(calls, 200)).not.toContain("#ffd76a");
  });

  it("rings what is pointed at in white, also on nodes that have a locked stat", () => {
    const { ctx, calls } = recorder();
    paintTree(ctx, {
      ...base,
      matches: new Set([1, 2]),
      giving: new Set<number>(),
      tints: new Map([[1, ["#aaaaaa"]]]),
      pointed: new Set([1, 2]),
    });
    expect(ringsAt(calls, 100)).toEqual(["#aaaaaa", "#ece8df"]);
    expect(ringsAt(calls, 200)).toEqual(["#ece8df"]);
  });

  it("rings a node once in the colour of each locked stat it has", () => {
    const { ctx, calls } = recorder();
    paintTree(ctx, {
      ...base,
      allocated: new Set([1]),
      matches: new Set([1, 2]),
      giving: new Set([1]),
      tints: new Map([
        [1, ["#aaaaaa", "#bbbbbb"]],
        [2, ["#bbbbbb"]],
      ]),
    });
    expect(ringsAt(calls, 100)).toEqual(expect.arrayContaining(["#aaaaaa", "#bbbbbb"]));
    expect(ringsAt(calls, 200)).toContain("#bbbbbb");
    expect(ringsAt(calls, 200)).not.toContain("#aaaaaa");
    expect(ringsAt(calls, 200)).not.toContain("#6fcf7f");
  });
});

describe("paintTree", () => {
  it("clears the canvas at the device pixel ratio", () => {
    const { ctx, calls } = recorder();
    paintTree(ctx, base);
    expect(calls[0]).toMatchObject({ op: "setTransform", args: [2, 0, 0, 2, 0, 0] });
    expect(count(calls, "clearRect")).toBe(1);
  });

  it("draws each link once, and none from a node whose links are hidden", () => {
    const { ctx, calls } = recorder();
    paintTree(ctx, base);
    // 1-2 is drawn; 2-3 is not, because node 3 hides its links.
    expect(count(calls, "lineTo")).toBe(1);
  });

  it("skips nodes that are off screen", () => {
    const { ctx, calls } = recorder();
    paintTree(ctx, base);
    // Three nodes are on screen; the keystone is millions of units away.
    expect(calls.filter((c) => c.op === "arc" || c.op === "rect").length).toBeGreaterThanOrEqual(3);
    expect(calls.some((c) => c.args.includes(9_000_100))).toBe(false);
  });

  it("lights a link only when both its nodes are allocated, and fills allocated nodes in gold", () => {
    const plain = recorder();
    paintTree(plain.ctx, base);
    const lit = recorder();
    paintTree(lit.ctx, { ...base, allocated: new Set([1, 2]) });

    const strokes = (r: ReturnType<typeof recorder>) =>
      r.calls.filter((c) => c.op === "stroke").map((c) => c.stroke);
    expect(strokes(lit)[0]).toBe("#cba75e");
    expect(strokes(plain)).not.toContain("#cba75e");
    expect(lit.calls.some((c) => c.op === "fill" && c.fill === "#cba75e")).toBe(true);
    expect(plain.calls.some((c) => c.op === "fill" && c.fill === "#cba75e")).toBe(false);
  });

  it("rings matching nodes while searching, and never writes names over the map", () => {
    const quiet = recorder();
    paintTree(quiet.ctx, { ...base, matches: new Set<number>() });
    const found = recorder();
    paintTree(found.ctx, { ...base, matches: new Set([1]), view: { x: 100, y: 100, scale: 0.5 } });

    // Scale 0.5: a small node's radius is 21 px, its ring 5 px wider, in the match colour.
    expect(
      found.calls.some((c) => c.op === "arc" && c.args[2] === 26 && c.stroke === "#6fcf7f"),
    ).toBe(true);
    expect(quiet.calls.some((c) => c.op === "arc" && c.stroke === "#6fcf7f")).toBe(false);
    expect(found.calls.some((c) => c.op === "fillText")).toBe(false);
  });

  it("rings an allocated node too, so gold is not the only sign", () => {
    const plain = recorder();
    paintTree(plain.ctx, base);
    const mine = recorder();
    paintTree(mine.ctx, { ...base, allocated: new Set([1]) });
    expect(count(mine.calls, "stroke")).toBeGreaterThan(count(plain.calls, "stroke") - 1);
    expect(mine.calls.some((c) => c.op === "arc" && c.stroke === "#cba75e")).toBe(true);
    expect(plain.calls.some((c) => c.op === "arc" && c.stroke === "#cba75e")).toBe(false);
  });

  it("marks what the plan added with a ring and a plus, so colour is not the only sign", () => {
    const plain = recorder();
    paintTree(plain.ctx, { ...base, allocated: new Set([1]) });
    const planned = recorder();
    paintTree(planned.ctx, { ...base, allocated: new Set([1]), added: new Set([1]) });

    expect(count(planned.calls, "arc")).toBe(count(plain.calls, "arc") + 1);
    // The plus is two short strokes.
    expect(count(planned.calls, "lineTo")).toBe(count(plain.calls, "lineTo") + 2);
  });

  it("marks what the plan removed from the character with a dashed ring and a cross", () => {
    const plain = recorder();
    paintTree(plain.ctx, base);
    const cut = recorder();
    paintTree(cut.ctx, { ...base, removed: new Set([1]) });

    expect(
      cut.calls.some((c) => c.op === "setLineDash" && (c.args[0] as number[]).length > 0),
    ).toBe(true);
    expect(count(cut.calls, "arc")).toBe(count(plain.calls, "arc") + 1);
    expect(count(cut.calls, "lineTo")).toBe(count(plain.calls, "lineTo") + 2);
    // The dash is turned off again for what follows.
    const last = cut.calls.filter((c) => c.op === "setLineDash").at(-1);
    expect(last?.args[0]).toEqual([]);
  });

  it("previews a path, and what a removal would cut, with dashed rings", () => {
    const plain = recorder();
    paintTree(plain.ctx, base);
    const preview = recorder();
    paintTree(preview.ctx, { ...base, previewAdd: new Set([1, 2]), previewCut: new Set([3]) });

    expect(count(preview.calls, "arc")).toBe(count(plain.calls, "arc") + 3);
    expect(preview.calls.some((c) => c.op === "arc" && c.stroke === "#ee6a5f")).toBe(true);
  });

  it("marks a locked node with a padlock, so it is not told by colour", () => {
    const plain = recorder();
    paintTree(plain.ctx, { ...base, allocated: new Set([1]) });
    const kept = recorder();
    paintTree(kept.ctx, { ...base, allocated: new Set([1]), locked: new Set([1]) });
    expect(count(kept.calls, "strokeRect")).toBe(count(plain.calls, "strokeRect") + 1);
  });

  it("draws the padlock big enough to see with the whole tree in view", () => {
    const padlock = {} as CanvasImageSource;
    const heightAt = (scale: number) => {
      const { ctx, calls } = recorder();
      const view = { x: 100, y: 100, scale };
      paintTree(ctx, { ...base, view, allocated: new Set([1]), locked: new Set([1]), padlock });
      return calls.find((c) => c.op === "drawImage")?.args[4];
    };
    expect(heightAt(0.01)).toBeGreaterThanOrEqual(15);
    // Noticed by its ring, not by covering what is around it.
    expect(heightAt(0.17)).toBeLessThanOrEqual(24);
    expect(heightAt(1)).toBeGreaterThan(heightAt(0.01) as number);
  });

  it("colours a node by what it gives, and keeps a gold frame on allocated ones", () => {
    const all = [node(1, 0, 0, { stats: ["15% increased Fire Damage"] })];
    const one = { ...base, nodes: all, byId: new Map(all.map((n) => [n.id, n])) };
    const plain = recorder();
    paintTree(plain.ctx, one);
    const mine = recorder();
    paintTree(mine.ctx, { ...one, allocated: new Set([1]) });
    const fills = (r: ReturnType<typeof recorder>) =>
      r.calls.filter((c) => c.op === "fill").map((c) => c.fill);
    expect(fills(plain)).toContain("#e8743b");
    expect(fills(mine)).toEqual(expect.arrayContaining(["#cba75e", "#e8743b"]));
  });

  it("draws a curved link as the short arc around its middle", () => {
    const pair = [
      node(1, 100, 0, { links: [2], curves: [[2, 0, 0]] }),
      node(2, 0, 100, { links: [1] }),
    ];
    const { ctx, calls } = recorder();
    paintTree(ctx, { ...base, nodes: pair, byId: new Map(pair.map((n) => [n.id, n])) });
    const arc = calls.find((c) => c.op === "arc" && c.args.length === 6);
    expect(arc?.args.slice(0, 3)).toEqual([100, 100, 100]);
    expect(arc?.args[3]).toBeCloseTo(0);
    expect(arc?.args[4]).toBeCloseTo(Math.PI / 2);
    expect(arc?.args[5]).toBe(false);
    expect(count(calls, "lineTo")).toBe(0);
  });

  it("draws a link when only its other end is on screen", () => {
    const pair = [node(1, 5000, 0, { links: [2] }), node(2, 0, 0, { links: [1] })];
    const { ctx, calls } = recorder();
    paintTree(ctx, { ...base, nodes: pair, byId: new Map(pair.map((n) => [n.id, n])) });
    expect(count(calls, "lineTo")).toBe(1);
  });

  describe("with the game's pictures", () => {
    const sheet = (name: string) => ({ name }) as unknown as CanvasImageSource;
    const at = [0, 0, 10, 10] as const;
    const art = {
      sprites: {
        skills: { "normal:life": at },
        frame: {
          PSSkillFrame: [1, 0, 10, 10],
          PSSkillFrameHighlighted: [2, 0, 10, 10],
          PSSkillFrameActive: [3, 0, 10, 10],
        },
        "mastery-effect-active": { Glow: at },
      },
      sheets: Object.fromEntries(
        ["skills", "skills-disabled", "frame", "mastery-effect-active"].map((name) => [
          name,
          sheet(name),
        ]),
      ),
    } as const;
    const all = [
      node(1, 0, 0, { links: [2], icon: "life" }),
      node(2, 100, 0, { links: [1, 3, 5], icon: "life" }),
      node(3, 200, 0, { links: [2], icon: "life" }),
      node(5, 100, 50, { kind: "mastery", links: [2], effect: "Glow" }),
    ];
    const drawn = (allocated: number[]) => {
      const { ctx, calls } = recorder();
      paintTree(ctx, {
        ...base,
        nodes: all,
        byId: new Map(all.map((n) => [n.id, n])),
        allocated: new Set(allocated),
        art,
      });
      return calls
        .filter((c) => c.op === "drawImage")
        .map((c) => [(c.args[0] as unknown as { name: string }).name, c.args[1], c.alpha]);
    };

    it("frames nodes as allocated, next to it, or neither, with a lit or dull icon", () => {
      const pictures = drawn([1]);
      expect(
        pictures
          .filter(([name]) => name === "frame")
          .map(([, x]) => x)
          .sort(),
      ).toEqual([1, 2, 3]);
      expect(pictures.filter(([name]) => name === "skills")).toHaveLength(1);
      expect(pictures.filter(([name]) => name === "skills-disabled")).toHaveLength(2);
    });

    it("lights a cluster's picture once one of its nodes is allocated, and dims it before", () => {
      const glow = (allocated: number[]) =>
        drawn(allocated).find(([name]) => /mastery/.test(String(name)))?.[2];
      expect(glow([1])).toBeLessThan(0.5);
      expect(glow([1, 2])).toBe(1);
    });
  });

  it("outlines the selected and the hovered node", () => {
    const none = recorder();
    paintTree(none.ctx, base);
    const both = recorder();
    paintTree(both.ctx, { ...base, selectedId: 1, hoveredId: 2 });
    expect(count(both.calls, "stroke")).toBeGreaterThan(count(none.calls, "stroke"));
  });
});
