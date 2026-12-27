import { beforeEach, describe, expect, it } from "vitest";
import {
  addPlanner,
  loadPlanners,
  MAX_NAME,
  MAX_PLANNERS,
  nameOf,
  removePlanner,
  renamePlanner,
  savePlanners,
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
