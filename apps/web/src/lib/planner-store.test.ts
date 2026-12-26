import { beforeEach, describe, expect, it } from "vitest";
import {
  addPlanner,
  closePlanner,
  groupPlanners,
  isOpen,
  loadPlanners,
  MAX_NAME,
  MAX_OPEN,
  MAX_PLANNERS,
  nameOf,
  openPlanner,
  pinPlanner,
  removePlanner,
  renamePlanner,
  savePlanners,
  seasonsOf,
  setSeason,
  type Planner,
} from "./planner-store";

beforeEach(() => localStorage.clear());

describe("planner tabs", () => {
  it("starts with one empty planner", () => {
    expect(loadPlanners()).toEqual([{ id: 1, className: "", ascendancy: "" }]);
  });

  it("keeps what was saved, and ignores damaged storage", () => {
    savePlanners([{ id: 3, className: "Witch", ascendancy: "Lich" }]);
    expect(loadPlanners()).toEqual([{ id: 3, className: "Witch", ascendancy: "Lich" }]);
    localStorage.setItem("poe2-tree-planners", "{nope");
    expect(loadPlanners()).toHaveLength(1);
  });

  it("numbers a new planner after the highest, up to the limit", () => {
    let list = loadPlanners();
    for (let i = 0; i < MAX_PLANNERS + 3; i++) list = addPlanner(list);
    expect(list).toHaveLength(MAX_PLANNERS);
    expect(list.at(-1)?.id).toBe(MAX_PLANNERS);
  });

  it("starts a planner with a name, class and ascendancy", () => {
    const list = addPlanner(loadPlanners(), {
      name: "  Boss   killer ",
      className: "Witch",
      ascendancy: "Lich",
    });
    expect(list[1]).toEqual({ id: 2, name: "Boss killer", className: "Witch", ascendancy: "Lich" });
  });

  it("goes by its number until it is named, and keeps its name for the next visit", () => {
    const list = loadPlanners();
    expect(nameOf(list[0]!)).toBe("Planner 1");
    savePlanners(renamePlanner(list, 1, "Mapper"));
    expect(nameOf(loadPlanners()[0]!)).toBe("Mapper");
  });

  it("ignores a blank name, and cuts a very long one", () => {
    const list = renamePlanner(loadPlanners(), 1, "Mapper");
    expect(nameOf(renamePlanner(list, 1, "   ")[0]!)).toBe("Mapper");
    expect(nameOf(renamePlanner(list, 1, "x".repeat(200))[0]!)).toHaveLength(MAX_NAME);
  });

  it("removes a planner and its saved nodes, but never the last one", () => {
    localStorage.setItem("poe2-tree-plan:planner:2:Witch", "{}");
    const list = addPlanner(loadPlanners());
    expect(removePlanner(list, 2).map((p) => p.id)).toEqual([1]);
    expect(localStorage.getItem("poe2-tree-plan:planner:2:Witch")).toBeNull();
    expect(removePlanner(loadPlanners(), 1)).toHaveLength(1);
  });
});

describe("builds without a tab", () => {
  const many = (count: number) => {
    let list = loadPlanners();
    while (list.length < count) list = addPlanner(list);
    return list;
  };
  const tabs = (list: Planner[]) => list.filter(isOpen).map((p) => p.id);

  it("closes the leftmost tab when the bar is full, and keeps the build", () => {
    const list = many(MAX_OPEN + 1);
    expect(list).toHaveLength(MAX_OPEN + 1);
    expect(tabs(list)).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it("never closes the tab the user is on to make room", () => {
    expect(tabs(addPlanner(many(MAX_OPEN), {}, 1))).toEqual([1, 3, 4, 5, 6, 7]);
  });

  it("opens a closed build at the end of the bar, and leaves an open one where it is", () => {
    const list = closePlanner(many(3), 1);
    expect(tabs(list)).toEqual([2, 3]);
    expect(tabs(openPlanner(list, 1))).toEqual([2, 3, 1]);
    expect(tabs(openPlanner(list, 2))).toEqual([2, 3]);
  });

  it("keeps a tab: the last one does not close, and deleting it opens another", () => {
    const list = closePlanner(many(2), 1);
    expect(tabs(closePlanner(list, 2))).toEqual([2]);
    expect(tabs(removePlanner(list, 2))).toEqual([1]);
  });

  it("keeps season, pin and closed for the next visit, and through a rename", () => {
    let list = addPlanner(loadPlanners(), { season: " Runes  of Aldur " });
    list = renamePlanner(pinPlanner(closePlanner(list, 2), 2, true), 2, "Mapper");
    savePlanners(list);
    expect(loadPlanners()[1]).toEqual({
      id: 2,
      name: "Mapper",
      className: "",
      ascendancy: "",
      season: "Runes of Aldur",
      pinned: true,
      closed: true,
    });
    expect(setSeason(list, 2, " ")[1]).not.toHaveProperty("season");
    expect(pinPlanner(list, 2, false)[1]).not.toHaveProperty("pinned");
  });
});

describe("the drawer's groups", () => {
  const build = (id: number, name: string, className: string, more = {}): Planner => ({
    id,
    name,
    className,
    ascendancy: "",
    ...more,
  });
  const list = [
    build(1, "Old bow", "Ranger", { season: "First" }),
    build(2, "Mystery", ""),
    build(3, "Zombies", "Witch", { season: "Second", ascendancy: "Lich" }),
    build(4, "Chaos", "Witch", { season: "Second" }),
    build(5, "Bow", "Ranger", { season: "Second" }),
    build(6, "Best", "Monk", { season: "First", pinned: true }),
    build(7, "Later", "Monk"),
  ];
  const shape = (query?: string) =>
    groupPlanners(list, query).map((group) => [
      group.title,
      ...group.classes.map((c) => `${c.className}: ${c.planners.map(nameOf).join(", ")}`),
    ]);

  it("puts favourites first, then the newest season, then class, and no season last", () => {
    expect(shape()).toEqual([
      ["Favourites", "Monk: Best"],
      ["First", "Ranger: Old bow"],
      ["Second", "Ranger: Bow", "Witch: Chaos, Zombies"],
      ["No season", "Monk: Later", "No class yet: Mystery"],
    ]);
    expect(seasonsOf(list)).toEqual(["First", "Second"]);
  });

  it("searches name, class, ascendancy and season, and needs every word", () => {
    expect(shape("second witch")).toEqual([["Second", "Witch: Chaos, Zombies"]]);
    expect(shape("LICH")).toEqual([["Second", "Witch: Zombies"]]);
    expect(shape("nothing like it")).toEqual([]);
  });
});
