/** The build planner tabs: which there are and what each is for. Their nodes are saved by the plan hook. */

export interface Planner {
  id: number;
  /** What the user calls it; without one it goes by its number. */
  name?: string;
  className: string;
  ascendancy: string;
}

export const MAX_PLANNERS = 6;
export const MAX_NAME = 40;
export const planKeyOf = (id: number, className: string) => `planner:${id}:${className}`;
export const nameOf = (planner: Planner) => planner.name ?? `Planner ${planner.id}`;
/** A name as it is kept: trimmed and not too long; none if nothing is left. */
const cleanName = (name: string) =>
  name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME) || undefined;
const named = (planner: Planner, name: string): Planner => {
  const kept = cleanName(name);
  const rest = { id: planner.id, className: planner.className, ascendancy: planner.ascendancy };
  return kept ? { ...rest, name: kept } : rest;
};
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
        typeof p.ascendancy === "string" &&
        (p.name === undefined || typeof p.name === "string"),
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

/** The number the next planner gets. */
export const nextId = (list: readonly Planner[]) => Math.max(0, ...list.map((p) => p.id)) + 1;

export function addPlanner(
  list: readonly Planner[],
  start: { name?: string; className?: string; ascendancy?: string } = {},
): Planner[] {
  if (list.length >= MAX_PLANNERS) return [...list];
  const id = nextId(list);
  clearPlans(id);
  const planner = { id, className: start.className ?? "", ascendancy: start.ascendancy ?? "" };
  return [...list, named(planner, start.name ?? "")];
}

/** Gives a planner another name. A blank name changes nothing. */
export const renamePlanner = (list: readonly Planner[], id: number, name: string): Planner[] =>
  list.map((p) => (p.id === id && cleanName(name) ? named(p, name) : p));

export function removePlanner(list: readonly Planner[], id: number): Planner[] {
  if (list.length <= 1) return [...list];
  clearPlans(id);
  return list.filter((p) => p.id !== id);
}
