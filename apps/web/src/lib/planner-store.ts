/** The build planner tabs: which there are and what each is for. Their nodes are saved by the plan hook. */

export interface Planner {
  id: number;
  className: string;
  ascendancy: string;
}

export const MAX_PLANNERS = 6;
const KEY = "poe2-tree-planners";
const first = (): Planner[] => [{ id: 1, className: "", ascendancy: "" }];

export function loadPlanners(): Planner[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!Array.isArray(stored)) return first();
    const list = (stored as Partial<Planner>[]).filter(
      (p): p is Planner =>
        Number.isInteger(p?.id) &&
        typeof p.className === "string" &&
        typeof p.ascendancy === "string",
    );
    return list.length ? list.slice(0, MAX_PLANNERS) : first();
  } catch {
    return first();
  }
}

export function savePlanners(list: readonly Planner[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage is blocked or full: the tabs last until a reload.
  }
}

/** Removes the saved nodes of a planner number, so that a reused number starts empty. */
function clearPlans(id: number): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`poe2-tree-plan:planner:${id}:`)) localStorage.removeItem(key);
    }
  } catch {
    // Storage is blocked: nothing to clean.
  }
}

export function addPlanner(list: readonly Planner[]): Planner[] {
  if (list.length >= MAX_PLANNERS) return [...list];
  const id = Math.max(0, ...list.map((p) => p.id)) + 1;
  clearPlans(id);
  return [...list, { id, className: "", ascendancy: "" }];
}

export function removePlanner(list: readonly Planner[], id: number): Planner[] {
  if (list.length <= 1) return [...list];
  clearPlans(id);
  return list.filter((p) => p.id !== id);
}
