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

    expect(outcome).toEqual({ removed: [2, 3] });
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

  it("keeps the plan for the next visit", () => {
    const first = plan();
    act(() => void first.result.current.allocate(3));
    first.unmount();

    const { result } = plan();
    expect(ids(result.current.allocated)).toEqual([0, 1, 2, 3]);
    expect(result.current.restarted).toBe(false);
  });

  it("starts again from the new character, and says so, when the character changes", () => {
    const { result, rerender } = plan("a");
    act(() => void result.current.allocate(3));

    rerender({ planKey: "b", base: [1, 5] });

    expect(ids(result.current.allocated)).toEqual([0, 1, 5]);
    expect(result.current.restarted).toBe(true);
    expect(result.current.canUndo).toBe(false);
  });

  it("ignores stored nodes that are not on the tree, and damaged storage", () => {
    localStorage.setItem(
      "poe2-tree-plan",
      JSON.stringify({ key: "a", nodes: [1, 2, 999, "x", 1.5] }),
    );
    expect(ids(plan().result.current.allocated)).toEqual([0, 1, 2]);

    localStorage.setItem("poe2-tree-plan", "{not json");
    expect(ids(plan().result.current.allocated)).toEqual([0, 1]);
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
});
