import { useEffect, useMemo, useState } from "react";
import {
  connectedFromRoots,
  heldByLocks,
  keepJoined,
  missingUnlocks,
  notAllocatableBecause,
  pathTo,
  pointsUsed,
  release as releaseNode,
  type Graph,
  type Setup,
} from "./tree-allocation";

/** What the saved plans' keys start with. */
export const PLAN_KEYS = "poe2-tree-plan:";
const storageKey = (planKey: string) => `${PLAN_KEYS}${planKey}`;
/** How many steps can be undone. */
const MAX_UNDO = 100;

export type AllocateResult = { ok: true; added: number[] } | { ok: false; reason: string };
export type LockResult =
  { ok: true; locked: boolean; added: number[]; removed: number[] } | { ok: false; reason: string };

interface Input {
  graph: Graph;
  /** Null when there is no class to plan for. */
  setup: Setup | null;
  /** The character's nodes: the plan starts as these. */
  base: readonly number[];
  /** Names the plan: each has its own saved nodes, and starts from `base`. */
  planKey: string;
  /** The most points `allocate` may bring the plan to. */
  limit?: { main: number; ascendancy: number };
  /** Keeps plans and their undo steps while the component using them is away. */
  memory?: Map<string, PlanState>;
}

interface Step {
  allocated: Set<number>;
  /** Nodes that cannot be removed, nor their only way to the start. */
  locked: Set<number>;
}

/** A plan as held: nodes of an ascendancy that is not chosen are kept, and only hidden. */
export interface PlanState extends Step {
  key: string;
  undo: Step[];
  /** The starting nodes the plan was made from. */
  base: readonly number[];
}

const sameIds = (a: readonly number[], b: readonly number[]) =>
  a === b || (a.length === b.length && a.every((id, at) => id === b[at]));

/** The same changes, made to other starting nodes: what a newer character does to a trial on it. */
function rebase(state: PlanState, base: readonly number[]): PlanState {
  if (sameIds(state.base, base)) return state;
  const was = new Set(state.base);
  const allocated = new Set(base.filter((id) => !was.has(id) || state.allocated.has(id)));
  for (const id of state.allocated) if (!was.has(id)) allocated.add(id);
  return { ...state, allocated, base, undo: [] };
}

function baseSet(graph: Graph, setup: Setup | null, base: readonly number[]): Set<number> {
  return new Set([...base.filter((id) => graph.has(id)), ...(setup?.roots ?? [])]);
}

/**
 * Keeps what the rules allow: allowed nodes joined to a root, plus the branches of locked nodes and
 * the character's own.
 */
export function sanitize(
  graph: Graph,
  setup: Setup | null,
  nodes: ReadonlySet<number>,
  base: ReadonlySet<number>,
  locked: ReadonlySet<number> = new Set(),
): Set<number> {
  if (!setup) return new Set(nodes);
  const allowed = new Set(
    [...nodes].filter((id) => base.has(id) || notAllocatableBecause(graph, setup, id) === null),
  );
  return keepJoined(graph, allowed, setup, locked, base);
}

/** Plans as they were loaded. Saving one back could undo what another window has saved since. */
const untouched = new WeakSet<PlanState>();

/** The saved plan for this key, else the starting nodes. */
function start(input: Input, planKey = input.planKey): PlanState {
  const state = load(input, planKey);
  untouched.add(state);
  return state;
}

function load(input: Input, planKey: string): PlanState {
  const { graph, setup } = input;
  const held = input.memory?.get(planKey);
  const { base } = input;
  if (held) return rebase(held, base);
  const idsIn = (list: unknown) =>
    (Array.isArray(list) ? list : []).filter(
      (id): id is number => Number.isInteger(id) && graph.has(id as number),
    );
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey(planKey)) ?? "null") as {
      nodes?: unknown;
      locked?: unknown;
      base?: unknown;
    } | null;
    if (stored && Array.isArray(stored.nodes)) {
      const state = {
        key: planKey,
        allocated: new Set(idsIn(stored.nodes)),
        locked: new Set(idsIn(stored.locked)),
        undo: [],
      };
      const from = Array.isArray(stored.base) ? (stored.base as number[]) : base;
      return rebase({ ...state, base: from }, base);
    }
  } catch {
    // Storage is blocked or holds something else: start from the beginning.
  }
  return {
    key: planKey,
    allocated: baseSet(graph, setup, input.base),
    locked: new Set(),
    undo: [],
    base,
  };
}

/** Saves a plan in this browser, for the tab that opens it under this key. */
export function savePlan(
  planKey: string,
  nodes: Iterable<number>,
  locked: Iterable<number> = [],
  base: readonly number[] = [],
): void {
  const held = [...locked];
  try {
    localStorage.setItem(
      storageKey(planKey),
      JSON.stringify({
        nodes: [...nodes],
        ...(held.length > 0 ? { locked: held } : {}),
        // Kept even when empty: a character can start without nodes and get some later.
        base,
      }),
    );
  } catch {
    // Storage is blocked or full: the plan lasts until a reload.
  }
}

/**
 * The plan on the tree: the starting nodes plus what the user has allocated or removed, with
 * undo. Kept apart from the character: a newer one from PoB2 replaces the starting nodes, and the
 * user's changes are made again on top. Saved in this browser under its `planKey`.
 */
export function useTreePlan(input: Input) {
  const { graph, setup, planKey } = input;
  const [state, setState] = useState(() => start(input));
  let current = state;
  if (state.key !== planKey) {
    // Another plan: load it now, in this render, so nothing draws the old one.
    current = start(input);
    setState(current);
  } else if (!sameIds(state.base, input.base)) {
    current = rebase(state, input.base);
    setState(current);
  }
  const { undo } = current;
  const characterNodes = input.base;
  const base = useMemo(() => baseSet(graph, setup, characterNodes), [graph, setup, characterNodes]);
  // Read through the rules, so choosing another ascendancy drops only that ascendancy's nodes.
  const allocated = useMemo(
    () => sanitize(graph, setup, current.allocated, base, current.locked),
    [graph, setup, current.allocated, base, current.locked],
  );
  const locked = useMemo(
    () => new Set([...current.locked].filter((id) => allocated.has(id))),
    [current.locked, allocated],
  );
  /**
   * What a lock keeps although nothing joins it to the start. Removing nodes cannot bring this
   * about, but a plan saved earlier, or a newer character, can.
   */
  const detached = useMemo(() => {
    if (!setup || locked.size === 0) return new Set<number>();
    const joined = connectedFromRoots(graph, allocated, setup);
    return new Set([...heldByLocks(graph, allocated, locked)].filter((id) => !joined.has(id)));
  }, [graph, setup, allocated, locked]);

  const { memory } = input;
  useEffect(() => {
    memory?.set(current.key, current);
    if (setup && !untouched.has(current))
      savePlan(current.key, current.allocated, current.locked, current.base);
  }, [memory, current, setup]);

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

  /** Nodes of ascendancies other than the chosen one: not shown, and not lost. */
  const hidden = [...current.allocated].filter((id) => {
    const node = graph.get(id);
    const ascendancy = node?.ascendancy ?? node?.unlock?.ascendancy;
    return ascendancy && ascendancy !== setup?.ascendancy && !allocated.has(id);
  });
  const step: Step = { allocated: current.allocated, locked: current.locked };
  const remember = (list: readonly Step[], last: Step) => [...list.slice(-(MAX_UNDO - 1)), last];
  const change = (next: ReadonlySet<number>, locks: Set<number> = current.locked) =>
    setState({
      ...current,
      allocated: new Set([...next, ...hidden]),
      locked: locks,
      undo: remember(undo, step),
    });

  /** The points still missing on the way to a node, or why there is no way. */
  const wayTo = (id: number): AllocateResult => {
    if (!setup) return { ok: false, reason: "Choose a class to plan for first." };
    const why = allocated.has(id) ? null : notAllocatableBecause(graph, setup, id);
    if (why) return { ok: false, reason: why };
    if (missingUnlocks(graph, allocated, id).length > 0) {
      return { ok: false, reason: "Other nodes must be allocated before this one." };
    }
    const path = pathTo(graph, allocated, setup, id);
    if (path === null) {
      return { ok: false, reason: "Nothing you have allocated leads to this node." };
    }
    const over = refusal(path);
    return over ? { ok: false, reason: over } : { ok: true, added: path };
  };

  /** Why allocating `path` would go over the limit; null if it would not. */
  const refusal = (path: readonly number[]): string | null => {
    if (!setup) return null;
    const cost = pointsUsed(graph, new Set([...allocated, ...path]), setup);
    for (const kind of ["main", "ascendancy"] as const) {
      const most = input.limit?.[kind];
      if (most === undefined || cost[kind] <= most || cost[kind] <= points[kind]) continue;
      const name = kind === "main" ? "points" : "ascendancy points";
      const left = Math.max(0, most - points[kind]);
      return `That needs ${cost[kind] - points[kind]} ${name}, and you have ${left} ${name} left.`;
    }
    return null;
  };

  return {
    allocated,
    added,
    removed,
    points,
    canUndo: undo.length > 0,
    /** Allocates the path to a node. */
    allocate(id: number): AllocateResult {
      const way = wayTo(id);
      if (way.ok && way.added.length > 0) change(new Set([...allocated, ...way.added]));
      return way;
    },
    wayTo,
    /** Nodes that stay with their branch; and the branches nothing joins to the start now. */
    locked,
    detached,
    /**
     * Locks a node, allocating the way to it first if need be, or unlocks it. Unlocking a branch
     * that nothing joins lets go of it. One step for undo.
     */
    toggleLock(id: number): LockResult {
      if (setup?.roots.includes(id)) {
        return { ok: false, reason: "Your tree starts here, so it always stays." };
      }
      const locks = new Set(current.locked);
      if (locked.has(id)) {
        locks.delete(id);
        const next = sanitize(graph, setup, allocated, base, locks);
        change(next, locks);
        return {
          ok: true,
          locked: false,
          added: [],
          removed: [...allocated].filter((node) => !next.has(node)),
        };
      }
      locks.add(id);
      if (allocated.has(id)) {
        change(allocated, locks);
        return { ok: true, locked: true, added: [], removed: [] };
      }
      const way = wayTo(id);
      if (!way.ok) return way;
      change(new Set([...allocated, ...way.added]), locks);
      return { ok: true, locked: true, added: way.added, removed: [] };
    },
    /** Puts a whole allocation in place of the plan, as one step that undo takes back. */
    replace(ids: readonly number[]) {
      change(new Set([...ids, ...(setup?.roots ?? [])]));
    },
    refusal,
    /** Puts nodes into a plan that may not be the open one, keeping a step to undo it. */
    replaceFor(key: string, ids: readonly number[]) {
      // Exactly these: nothing hidden from the old plan comes along. Undo still has all of it.
      if (key === current.key) {
        return setState({
          ...current,
          allocated: new Set(ids),
          locked: new Set(),
          undo: remember(undo, step),
        });
      }
      const target = start(input, key);
      const next = {
        ...target,
        allocated: new Set(ids),
        locked: new Set<number>(),
        undo: remember(target.undo, { allocated: target.allocated, locked: target.locked }),
      };
      input.memory?.set(key, next);
      savePlan(key, next.allocated);
    },
    /** Removes a node and whatever it cuts off, unless a locked node (`heldFor`) needs it. */
    release(id: number): { removed: number[]; heldFor: number[] } {
      if (!setup) return { removed: [], heldFor: [] };
      const result = releaseNode(graph, allocated, setup, id, locked);
      if (result.removed.length > 0) change(result.allocated);
      return { removed: result.removed, heldFor: result.heldFor };
    },
    undo() {
      const previous = undo.at(-1);
      if (previous) setState({ ...current, ...previous, undo: undo.slice(0, -1) });
    },
    /** Back to the starting nodes, with nothing locked (undoable). */
    reset() {
      setState({
        ...current,
        allocated: new Set(base),
        locked: new Set(),
        undo: remember(undo, step),
      });
    },
  };
}
