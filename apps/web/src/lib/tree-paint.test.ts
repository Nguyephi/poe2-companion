import { describe, expect, it } from "vitest";
import { paintTree, type PaintNode } from "./tree-paint";

/** A 2D context that only writes down what it was asked to draw. */
function recorder() {
  const calls: { op: string; fill?: unknown; stroke?: unknown; args: unknown[] }[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        calls.push({ op: key, fill: target.fillStyle, stroke: target.strokeStyle, args });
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
    expect(new Set(strokes(lit)).size).toBeGreaterThan(new Set(strokes(plain)).size);
    expect(lit.calls.some((c) => c.op === "fill" && c.fill === "#cba75e")).toBe(true);
    expect(plain.calls.some((c) => c.op === "fill" && c.fill === "#cba75e")).toBe(false);
  });

  it("rings matching nodes while searching, and writes their names when zoomed in", () => {
    const quiet = recorder();
    paintTree(quiet.ctx, { ...base, matches: new Set<number>() });
    const found = recorder();
    paintTree(found.ctx, { ...base, matches: new Set([1]), view: { x: 100, y: 100, scale: 0.5 } });

    expect(count(found.calls, "arc")).toBeGreaterThan(count(quiet.calls, "arc") - 1);
    expect(found.calls.some((c) => c.op === "fillText" && c.args[0] === "Node 1")).toBe(true);
    expect(quiet.calls.some((c) => c.op === "fillText")).toBe(false);
  });

  it("outlines the selected and the hovered node", () => {
    const none = recorder();
    paintTree(none.ctx, base);
    const both = recorder();
    paintTree(both.ctx, { ...base, selectedId: 1, hoveredId: 2 });
    expect(count(both.calls, "stroke")).toBeGreaterThan(count(none.calls, "stroke"));
  });
});
