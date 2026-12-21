import { useEffect, useMemo, useState } from "react";
import {
  notAllocatableBecause,
  pathTo,
  pointsUsed,
  release as releaseNode,
  type Graph,
  type Setup,
} from "./tree-allocation";

const STORAGE_KEY = "poe2-tree-plan";
/** How many steps can be undone. */
const MAX_UNDO = 100;

export type AllocateResult = { ok: true; added: number[] } | { ok: false; reason: string };

interface Input {
  graph: Graph;
  /** Null when there is no class to plan for. */
  setup: Setup | null;
  /** The character's nodes: the plan starts as these. */
  base: readonly number[];
  /** Names what the plan belongs to; a new one starts the plan again from `base`. */
  planKey: string;
}

interface State {
  key: string;
  allocated: Set<number>;
  undo: Set<number>[];
  restarted: boolean;
}

function baseSet(graph: Graph, setup: Setup | null, base: readonly number[]): Set<number> {
  return new Set([...base.filter((id) => graph.has(id)), ...(setup?.roots ?? [])]);
}

/** The saved plan if it is for this key, else the character's nodes. */
function start(input: Input): State {
  const { graph, setup, planKey } = input;
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      key?: unknown;
      nodes?: unknown;
    } | null;
    if (stored && typeof stored.key === "string" && Array.isArray(stored.nodes)) {
      if (stored.key !== planKey) {
        return {
          key: planKey,
          allocated: baseSet(graph, setup, input.base),
          undo: [],
          restarted: true,
        };
      }
      const nodes = stored.nodes.filter(
        (id): id is number => Number.isInteger(id) && graph.has(id as number),
      );
      return {
        key: planKey,
        allocated: new Set([...nodes, ...(setup?.roots ?? [])]),
        undo: [],
        restarted: false,
      };
    }
  } catch {
    // Storage is blocked or holds something else: start from the character.
  }
  return { key: planKey, allocated: baseSet(graph, setup, input.base), undo: [], restarted: false };
}

/**
 * The plan on the tree: the character's nodes plus what the user has allocated or removed, with
 * undo. Kept apart from the character, so syncing PoB2 never overwrites it, and saved in this
 * browser. A different `planKey` (another character or class) starts the plan again.
 */
export function useTreePlan(input: Input) {
  const { graph, setup, planKey } = input;
  const [state, setState] = useState(() => start(input));
  let current = state;
  if (state.key !== planKey) {
    // Another character: restart now, in this render, so nothing draws the old plan.
    current = start(input);
    setState(current);
  }
  const { allocated, undo, restarted } = current;

  useEffect(() => {
    if (!setup) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ key: planKey, nodes: [...allocated] }));
    } catch {
      // Storage is blocked or full: the plan lasts until a reload.
    }
  }, [allocated, planKey, setup]);

  const characterNodes = input.base;
  const base = useMemo(() => baseSet(graph, setup, characterNodes), [graph, setup, characterNodes]);
  const added = useMemo(
    () => new Set([...allocated].filter((id) => !base.has(id))),
    [allocated, base],
  );
  const removed = useMemo(
    () => new Set([...base].filter((id) => !allocated.has(id))),
    [allocated, base],
  );
  const points = useMemo(
    () => (setup ? pointsUsed(graph, allocated, setup) : { main: 0, ascendancy: 0 }),
    [graph, allocated, setup],
  );

  const change = (next: Set<number>) =>
    setState({
      ...current,
      allocated: next,
      undo: [...undo.slice(-(MAX_UNDO - 1)), allocated],
      restarted: false,
    });

  return {
    allocated,
    added,
    removed,
    points,
    canUndo: undo.length > 0,
    restarted,
    /** Allocates the path to a node. */
    allocate(id: number): AllocateResult {
      if (!setup) return { ok: false, reason: "Choose a class to plan for first." };
      const why = notAllocatableBecause(graph, setup, id);
      if (why) return { ok: false, reason: why };
      const path = pathTo(graph, allocated, setup, id);
      if (path === null)
        return { ok: false, reason: "Nothing you have allocated leads to this node." };
      if (path.length > 0) change(new Set([...allocated, ...path]));
      return { ok: true, added: path };
    },
    /** Removes a node and whatever it cuts off. */
    release(id: number): { removed: number[] } {
      if (!setup) return { removed: [] };
      const result = releaseNode(graph, allocated, setup, id);
      if (result.removed.length > 0) change(result.allocated);
      return { removed: result.removed };
    },
    undo() {
      const previous = undo.at(-1);
      if (previous) setState({ ...current, allocated: previous, undo: undo.slice(0, -1) });
    },
    /** Back to the character's own nodes (undoable). */
    reset() {
      change(base);
    },
  };
}
