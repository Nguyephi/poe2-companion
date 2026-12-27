/** The build planner tabs: which there are and what each is for. Their nodes are saved by the plan hook. */

export interface Planner {
  id: number;
  /** What the user calls it; without one it goes by its number. */
  name?: string;
  className: string;
  ascendancy: string;
  /** The season it was made for, in the user's words; none until it is known. */
  season?: string;
  /** Kept at the top of the drawer. */
  pinned?: boolean;
  /** In the drawer only, without a tab. */
  closed?: boolean;
}

export const MAX_PLANNERS = 200;
/** More tabs than this do not fit; the rest wait in the drawer. */
export const MAX_OPEN = 6;
export const MAX_NAME = 40;
export const planKeyOf = (id: number, className: string) => `planner:${id}:${className}`;
export const nameOf = (planner: Planner) => planner.name ?? `Planner ${planner.id}`;
/** A name as it is kept: trimmed and not too long; none if nothing is left. */
const cleanName = (name: string) =>
  name.trim().replace(/\s+/g, " ").slice(0, MAX_NAME) || undefined;
const without = (planner: Planner, field: "name" | "season" | "pinned" | "closed"): Planner => {
  const rest = { ...planner };
  delete rest[field];
  return rest;
};
const named = (planner: Planner, name: string): Planner => {
  const kept = cleanName(name);
  const rest = without(planner, "name");
  return kept ? { ...rest, name: kept } : rest;
};
const inSeason = (planner: Planner, season: string): Planner => {
  const kept = cleanName(season);
  const rest = without(planner, "season");
  return kept ? { ...rest, season: kept } : rest;
};
export const isOpen = (planner: Planner) => !planner.closed;
const opened = (planner: Planner) => without(planner, "closed");
/** There is always a tab: without one, the last of the list gets it. */
const withATab = (list: Planner[]): Planner[] =>
  list.some(isOpen) ? list : list.map((p, at) => (at === list.length - 1 ? opened(p) : p));
export const PLANNERS_KEY = "poe2-tree-planners";
const first = (): Planner[] => [{ id: 1, className: "", ascendancy: "" }];

export function loadPlanners(): Planner[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PLANNERS_KEY) ?? "null");
    if (!Array.isArray(stored)) return first();
    const list = (stored as Partial<Planner>[]).filter(
      (p): p is Planner =>
        Number.isInteger(p?.id) &&
        typeof p.className === "string" &&
        typeof p.ascendancy === "string" &&
        (p.name === undefined || typeof p.name === "string") &&
        (p.season === undefined || typeof p.season === "string"),
    );
    return list.length ? withATab(list.slice(0, MAX_PLANNERS)) : first();
  } catch {
    return first();
  }
}

export function savePlanners(list: readonly Planner[]): void {
  try {
    localStorage.setItem(PLANNERS_KEY, JSON.stringify(list));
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
  start: { name?: string; className?: string; ascendancy?: string; season?: string } = {},
  current?: number,
): Planner[] {
  if (list.length >= MAX_PLANNERS) return [...list];
  const id = nextId(list);
  clearPlans(id);
  const planner = { id, className: start.className ?? "", ascendancy: start.ascendancy ?? "" };
  const made = inSeason(named(planner, start.name ?? ""), start.season ?? "");
  return openPlanner([...list, { ...made, closed: true }], id, current);
}

/**
 * Gives a planner a tab, at the end of the bar. When the bar is full the leftmost tab closes, but
 * never the `current` one. A closed planner keeps everything and stays in the drawer.
 */
export function openPlanner(list: readonly Planner[], id: number, current?: number): Planner[] {
  const planner = list.find((p) => p.id === id);
  if (!planner?.closed) return [...list];
  const others = list.filter((p) => p.id !== id);
  const full = others.filter(isOpen).length >= MAX_OPEN;
  const out = full ? others.find((p) => isOpen(p) && p.id !== current) : undefined;
  return [...others.map((p) => (p === out ? { ...p, closed: true } : p)), opened(planner)];
}

/** Takes a planner's tab away and keeps the planner. The last tab stays. */
export function closePlanner(list: readonly Planner[], id: number): Planner[] {
  if (!list.some((p) => isOpen(p) && p.id !== id)) return [...list];
  return list.map((p) => (p.id === id ? { ...p, closed: true } : p));
}

/** Pins a planner to the top of the drawer, or takes it off. */
export const pinPlanner = (list: readonly Planner[], id: number, on: boolean): Planner[] =>
  list.map((p) => {
    if (p.id !== id) return p;
    return on ? { ...p, pinned: true } : without(p, "pinned");
  });

/** Says which season a planner is for. A blank season takes it off. */
export const setSeason = (list: readonly Planner[], id: number, season: string): Planner[] =>
  list.map((p) => (p.id === id ? inSeason(p, season) : p));

/** Every season in use, the one with the newest planner first. */
export const seasonsOf = (list: readonly Planner[]): string[] => [
  ...new Set([...list].sort((a, b) => b.id - a.id).flatMap((p) => p.season ?? [])),
];

export interface PlannerGroup {
  /** "Favourites", a season, or "No season". */
  title: string;
  classes: { className: string; planners: Planner[] }[];
}

const NO_SEASON = "No season";
const NO_CLASS = "No class yet";

/** The drawer's list: favourites, then by season (newest first) and class. Every word must match. */
export function groupPlanners(list: readonly Planner[], query = ""): PlannerGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const found = list.filter((p) => {
    const text = [nameOf(p), p.className, p.ascendancy, p.season ?? NO_SEASON]
      .join(" ")
      .toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const group = (title: string, planners: Planner[]): PlannerGroup[] => {
    if (planners.length === 0) return [];
    const names = [...new Set(planners.map((p) => p.className))].sort((a, b) =>
      a === "" ? 1 : b === "" ? -1 : a.localeCompare(b),
    );
    const classes = names.map((className) => ({
      className: className || NO_CLASS,
      planners: planners
        .filter((p) => p.className === className)
        .sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true })),
    }));
    return [{ title, classes }];
  };
  const rest = found.filter((p) => !p.pinned);
  return [
    ...group(
      "Favourites",
      found.filter((p) => p.pinned),
    ),
    ...seasonsOf(list).flatMap((season) =>
      group(
        season,
        rest.filter((p) => p.season === season),
      ),
    ),
    ...group(
      NO_SEASON,
      rest.filter((p) => !p.season),
    ),
  ];
}

/** Gives a planner another name. A blank name changes nothing. */
export const renamePlanner = (list: readonly Planner[], id: number, name: string): Planner[] =>
  list.map((p) => (p.id === id && cleanName(name) ? named(p, name) : p));

export function removePlanner(list: readonly Planner[], id: number): Planner[] {
  if (list.length <= 1) return [...list];
  clearPlans(id);
  return withATab(list.filter((p) => p.id !== id));
}
