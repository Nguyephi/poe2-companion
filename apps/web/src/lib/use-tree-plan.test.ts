import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildGraph, type GraphNode, type Setup } from "./tree-allocation";
import { useTreePlan } from "./use-tree-plan";

const node = (id: number, links: number[], extra: Partial<GraphNode> = {}): GraphNode => ({
  id,
  kind: "small",
  links,
  ...extra,
});
// 0 (start) - 1 - 2 - 3, a blighted 4, and a branch 1 - 5.
const graph = buildGraph([
  node(0, [1], { classStart: [0] }),
  node(1, [0, 2, 5]),
  node(2, [1, 3]),
  node(3, [2]),
  node(4, [], { blighted: true }),
  node(5, [1]),
]);
const setup: Setup = { classIndex: 0, ascendancy: null, roots: [0] };

const plan = (planKey = "a", base = [0, 1], useSetup: Setup | null = setup) =>
  renderHook(
    (props: { planKey: string; base: number[] }) =>
      useTreePlan({ graph, setup: useSetup, ...props }),
    { initialProps: { planKey, base } },
  );
const ids = (set: ReadonlySet<number>) => [...set].sort((a, b) => a - b);

beforeEach(() => localStorage.clear());

describe("useTreePlan", () => {
  it("starts from the character's nodes plus the roots, with nothing changed", () => {
    const { result } = plan("a", [1]);
    expect(ids(result.current.allocated)).toEqual([0, 1]);
    expect(ids(result.current.added)).toEqual([]);
    expect(ids(result.current.removed)).toEqual([]);
    expect(result.current.canUndo).toBe(false);
  });

  it("allocates a path, and says what was added", () => {
    const { result } = plan();
    let outcome: ReturnType<typeof result.current.allocate> | undefined;
    act(() => {
      outcome = result.current.allocate(3);
    });

    expect(outcome).toEqual({ ok: true, added: [2, 3] });
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
    expect(ids(result.current.added)).toEqual([2, 3]);
    expect(result.current.points).toEqual({ main: 3, ascendancy: 0 });
  });

  it("explains a node that cannot be allocated, and changes nothing", () => {
    const { result } = plan();
    let outcome: ReturnType<typeof result.current.allocate> | undefined;
    act(() => {
      outcome = result.current.allocate(4);
    });
    expect(outcome).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/cannot be allocated/i),
    });
    expect(ids(result.current.allocated)).toEqual([0, 1]);
    expect(result.current.canUndo).toBe(false);
  });

  it("releases a node with what it cuts off, and shows the character's nodes that went", () => {
    const { result } = plan("a", [1, 2, 3]);
    let outcome: ReturnType<typeof result.current.release> | undefined;
    act(() => {
      outcome = result.current.release(2);
    });

    expect(outcome).toEqual({ removed: [2, 3], heldFor: [] });
    expect(ids(result.current.allocated)).toEqual([0, 1]);
    expect(ids(result.current.removed)).toEqual([2, 3]);
  });

  it("undoes step by step, and resets to the character", () => {
    const { result } = plan();
    act(() => void result.current.allocate(3));
    act(() => void result.current.allocate(5));
    expect(result.current.canUndo).toBe(true);

    act(() => result.current.undo());
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);

    act(() => void result.current.allocate(5));
    act(() => result.current.reset());
    expect(ids(result.current.allocated)).toEqual([0, 1]);
    act(() => result.current.undo());
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3, 5]);
  });

  it("replaces the whole plan in one undoable step", () => {
    const { result } = plan();
    act(() => void result.current.allocate(5));
    act(() => result.current.replace([1, 2, 3]));
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
    act(() => result.current.undo());
    expect(ids(result.current.allocated)).toEqual([0, 1, 5]);
  });

  it("cleans a replacement that holds nodes it may not have", () => {
    const { result } = plan();
    // 4 is blighted, 3 is cut off (2 is missing).
    act(() => result.current.replace([1, 3, 4]));
    expect(ids(result.current.allocated)).toEqual([0, 1]);
  });

  it("keeps each plan key apart", () => {
    const { result, rerender } = plan("a");
    act(() => void result.current.allocate(3));
    rerender({ planKey: "b", base: [1] });
    expect(ids(result.current.allocated)).toEqual([0, 1]);
    expect(result.current.canUndo).toBe(false);
    rerender({ planKey: "a", base: [1] });
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
  });

  it("refuses a path that costs more points than are left", () => {
    const { result } = renderHook(() =>
      useTreePlan({ graph, setup, base: [0], planKey: "c", limit: { main: 2, ascendancy: 0 } }),
    );
    let outcome: ReturnType<typeof result.current.allocate> | undefined;
    act(() => void (outcome = result.current.allocate(3)));
    expect(outcome).toMatchObject({ ok: false, reason: expect.stringMatching(/2 points left/) });
    expect(ids(result.current.allocated)).toEqual([0]);
  });

  it("says why a path is over the limit before it is clicked", () => {
    const { result } = renderHook(() =>
      useTreePlan({ graph, setup, base: [0], planKey: "d", limit: { main: 2, ascendancy: 0 } }),
    );
    expect(result.current.refusal([1, 2, 3])).toMatch(/2 points left/);
    expect(result.current.refusal([1])).toBeNull();
  });

  it("writes another plan with a step to undo it", () => {
    localStorage.setItem("poe2-tree-plan:f", JSON.stringify({ nodes: [1] }));
    const memory = new Map();
    const { result, rerender } = renderHook(
      ({ planKey }) => useTreePlan({ graph, setup, base: [0], planKey, memory }),
      { initialProps: { planKey: "e" } },
    );
    act(() => result.current.replaceFor("f", [1, 2]));
    rerender({ planKey: "f" });
    expect(ids(result.current.allocated)).toEqual([0, 1, 2]);
    act(() => result.current.undo());
    expect(ids(result.current.allocated)).toEqual([0, 1]);
  });

  it("replaces the open plan with exactly the given nodes, hidden ones included", () => {
    const asc = buildGraph([
      node(0, [1], { classStart: [0] }),
      node(1, [0]),
      node(9, [8], { ascendancy: "X" }),
      node(8, [9], { ascendancy: "X" }),
    ]);
    localStorage.setItem("poe2-tree-plan:h", JSON.stringify({ nodes: [0, 9, 8] }));
    const { result } = renderHook(() => useTreePlan({ graph: asc, setup, base: [], planKey: "h" }));
    act(() => result.current.replaceFor("h", [1]));
    expect(JSON.parse(localStorage.getItem("poe2-tree-plan:h") ?? "")).toMatchObject({
      nodes: [1],
    });
  });

  it("keeps the plan for the next visit", () => {
    const first = plan();
    act(() => void first.result.current.allocate(3));
    first.unmount();

    const { result } = plan();
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
  });

  it("ignores stored nodes that are not on the tree, and damaged storage", () => {
    localStorage.setItem(
      "poe2-tree-plan:a",
      JSON.stringify({ key: "a", nodes: [1, 2, 999, "x", 1.5] }),
    );
    expect(ids(plan().result.current.allocated)).toEqual([0, 1, 2]);

    localStorage.setItem("poe2-tree-plan:a", "{not json");
    expect(ids(plan().result.current.allocated)).toEqual([0, 1]);
  });

  it("keeps the main-tree plan when only the ascendancy changes", () => {
    const withAscendancy = buildGraph([
      node(0, [1], { classStart: [0] }),
      node(1, [0, 2, 10]),
      node(2, [1]),
      node(10, [1, 11], { kind: "ascendancy-start", ascendancy: "A1" }),
      node(11, [10], { ascendancy: "A1" }),
    ]);
    const none: Setup = { classIndex: 0, ascendancy: null, roots: [0] };
    const asc: Setup = { classIndex: 0, ascendancy: "A1", roots: [0, 10] };
    const { result, rerender } = renderHook(
      (props: { setup: Setup }) =>
        useTreePlan({ graph: withAscendancy, setup: props.setup, base: [], planKey: "class:X" }),
      { initialProps: { setup: none } },
    );
    act(() => void result.current.allocate(2));
    rerender({ setup: asc });
    act(() => void result.current.allocate(11));
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 10, 11]);

    rerender({ setup: none });
    expect(ids(result.current.allocated)).toEqual([0, 1, 2]);
  });

  it("comes back through the loading key, and writes nothing while there is no setup", () => {
    const first = plan();
    act(() => void first.result.current.allocate(3));
    first.unmount();

    const { result, rerender } = renderHook(
      (props: { planKey: string; setup: Setup | null }) =>
        useTreePlan({ graph, base: [0, 1], ...props }),
      { initialProps: { planKey: "loading", setup: null as Setup | null } },
    );
    expect(JSON.parse(localStorage.getItem("poe2-tree-plan:a") ?? "{}").nodes).toContain(3);
    rerender({ planKey: "a", setup });
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
  });

  it("drops stored nodes that are cut off, blighted, or not allowed", () => {
    // 2 is cut off (1 is not stored), 4 is blighted.
    localStorage.setItem("poe2-tree-plan:a", JSON.stringify({ key: "a", nodes: [3, 4, 5] }));
    const { result } = plan("a", [], setup);
    expect(ids(result.current.allocated)).toEqual([0]);
  });

  describe("locked nodes", () => {
    /** A plan saved with a locked branch that nothing joins to the start. */
    const cutOff = () => {
      localStorage.setItem(
        "poe2-tree-plan:a",
        JSON.stringify({ nodes: [0, 2, 3], locked: [3], base: [] }),
      );
      return plan("a", []);
    };

    it("keeps the way to a locked node, and changes nothing", () => {
      const { result } = plan("a", []);
      act(() => void result.current.toggleLock(3));
      let outcome: ReturnType<typeof result.current.release> | undefined;
      act(() => void (outcome = result.current.release(1)));
      expect(outcome).toEqual({ removed: [], heldFor: [3] });
      expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);

      act(() => void result.current.toggleLock(3));
      act(() => void result.current.release(1));
      expect(ids(result.current.allocated)).toEqual([0]);
    });

    it("joins a saved branch that is cut off from the start", () => {
      const { result } = cutOff();
      expect(ids(result.current.detached)).toEqual([2, 3]);
      expect(result.current.points.main).toBe(2);

      let way: ReturnType<typeof result.current.allocate> | undefined;
      act(() => void (way = result.current.allocate(3)));
      expect(way).toEqual({ ok: true, added: [1] });
      expect(ids(result.current.detached)).toEqual([]);
    });

    it("does not remove the locked node itself", () => {
      const { result } = plan("a", []);
      act(() => void result.current.allocate(2));
      act(() => void result.current.toggleLock(2));
      act(() => void result.current.release(2));
      expect(ids(result.current.allocated)).toEqual([0, 1, 2]);
    });

    it("allocates the way to a node it locks, in one step for undo", () => {
      const { result } = plan("a", []);
      let outcome: ReturnType<typeof result.current.toggleLock> | undefined;
      act(() => void (outcome = result.current.toggleLock(3)));
      expect(outcome).toEqual({ ok: true, locked: true, added: [1, 2, 3], removed: [] });
      act(() => result.current.undo());
      expect(ids(result.current.allocated)).toEqual([0]);
      expect(ids(result.current.locked)).toEqual([]);
    });

    it("lets go of a branch that nothing joins when it is unlocked, and undo brings it back", () => {
      const { result } = cutOff();
      let outcome: ReturnType<typeof result.current.toggleLock> | undefined;
      act(() => void (outcome = result.current.toggleLock(3)));
      expect(outcome).toMatchObject({
        ok: true,
        locked: false,
        removed: expect.arrayContaining([2, 3]),
      });
      expect(ids(result.current.allocated)).toEqual([0]);
      act(() => result.current.undo());
      expect(ids(result.current.allocated)).toEqual([0, 2, 3]);
      expect(ids(result.current.locked)).toEqual([3]);
    });

    it("refuses to lock what cannot be allocated, and the start", () => {
      const { result } = plan("a", []);
      let outcome: ReturnType<typeof result.current.toggleLock> | undefined;
      act(() => void (outcome = result.current.toggleLock(4)));
      expect(outcome).toMatchObject({ ok: false });
      act(() => void (outcome = result.current.toggleLock(0)));
      expect(outcome).toMatchObject({ ok: false });
      expect(result.current.canUndo).toBe(false);
    });

    it("keeps locks and a detached branch for the next visit", () => {
      cutOff().unmount();
      const { result } = plan("a", []);
      expect(ids(result.current.allocated)).toEqual([0, 2, 3]);
      expect(ids(result.current.locked)).toEqual([3]);
    });
  });

  describe("a newer character", () => {
    it("replaces the starting nodes and keeps the user's own changes", () => {
      const { result, rerender } = plan("a", [1, 5]);
      act(() => void result.current.release(5));
      act(() => void result.current.allocate(2));
      rerender({ planKey: "a", base: [1, 5] });
      expect(ids(result.current.allocated)).toEqual([0, 1, 2]);
      // The character has since taken 3 by way of 2.
      rerender({ planKey: "a", base: [1, 2, 3, 5] });
      expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
      expect(ids(result.current.removed)).toEqual([5]);
    });

    it("is followed as it is when nothing was changed, also after a reload", () => {
      const first = plan("a", [1]);
      first.unmount();
      const { result, rerender } = plan("a", [1, 2]);
      expect(ids(result.current.allocated)).toEqual([0, 1, 2]);
      rerender({ planKey: "a", base: [1, 5] });
      expect(ids(result.current.allocated)).toEqual([0, 1, 5]);
    });
  });

  it("works when storage refuses to save", () => {
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    const { result } = plan();
    act(() => void result.current.allocate(3));
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
    spy.mockRestore();
  });

  it("does nothing without a class to plan for", () => {
    const { result } = plan("none", [], null);
    let outcome: ReturnType<typeof result.current.allocate> | undefined;
    act(() => {
      outcome = result.current.allocate(1);
    });
    expect(outcome).toMatchObject({ ok: false });
    expect(result.current.allocated.size).toBe(0);
  });

  it("takes in the nodes of a character that was first seen without any", () => {
    plan("empty", []).unmount();
    const { result } = plan("empty", [1, 2]);
    expect(ids(result.current.allocated)).toEqual([0, 1, 2]);
    expect(ids(result.current.removed)).toEqual([]);
  });

  it("does not lose nodes an ascendancy unlocks while another is chosen", () => {
    // 0 - 1, and 0 - 2 which only A1 (start 10, node 11) unlocks.
    const oracle = buildGraph([
      node(0, [1, 2], { classStart: [0] }),
      node(1, [0]),
      node(2, [0], { unlock: { nodes: [11], ascendancy: "A1" } }),
      node(10, [11], { kind: "ascendancy-start", ascendancy: "A1" }),
      node(11, [10], { ascendancy: "A1" }),
    ]);
    const withIt: Setup = { classIndex: 0, ascendancy: "A1", roots: [0, 10] };
    const none: Setup = { classIndex: 0, ascendancy: null, roots: [0] };
    const base: number[] = [];
    const { result, rerender } = renderHook(
      (props: { setup: Setup }) => useTreePlan({ graph: oracle, base, planKey: "o", ...props }),
      { initialProps: { setup: withIt } },
    );
    act(() => void result.current.allocate(11));
    act(() => void result.current.allocate(2));
    rerender({ setup: none });
    expect(ids(result.current.allocated)).toEqual([0]);
    act(() => void result.current.allocate(1));
    rerender({ setup: withIt });
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 10, 11]);
  });
});
