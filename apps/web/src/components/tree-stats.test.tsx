import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { compareTallies, tally } from "@poe2/engine";
import { readPobBuild } from "@poe2/items";
import { gearByStat } from "@/lib/stat-sources";
import { SAMPLE_XML } from "@/test/pob";
import { TreeStats } from "./tree-stats";

const rows = tally(["10% increased Armour", "+8 to Dexterity"]);
const after = tally(["25% increased Armour", "5% increased Attack Speed"]);

describe("TreeStats preview", () => {
  const show = () =>
    render(<TreeStats rows={rows} changed={[]} preview={compareTallies(after, rows)} />);
  const item = (text: RegExp) =>
    within(screen.getByRole("list", { name: "If you click this node" }))
      .getAllByText(text)[0]!
      .closest("li") as HTMLElement;

  it("marks an increase green and a loss red, with the number before", () => {
    show();
    const armour = item(/25% increased Armour/);
    expect(armour.querySelector(".text-better")).toHaveTextContent("+15");
    expect(armour).toHaveTextContent("now: 10% increased Armour");
    expect(item(/to Dexterity/).querySelector(".text-worse")).toHaveTextContent("-8");
  });

  it("marks a stat that is new as an increase", () => {
    show();
    expect(item(/Attack Speed/).querySelector(".text-better")).toBeInTheDocument();
  });
});

describe("TreeStats list", () => {
  const list = tally([
    "5% increased Attack Speed",
    "40% increased Attack Damage",
    "10% increased Damage if you've killed recently",
    "+8 to Dexterity",
  ]);
  const totals = () => screen.getByRole("group", { name: "Stat totals" });
  const lines = () =>
    within(totals())
      .queryAllByRole("listitem")
      .map((li) => li.textContent);

  it("puts the biggest first and tucks the situational ones away", () => {
    render(<TreeStats rows={list} changed={[]} preview={null} />);
    expect(lines()).toEqual([
      "40% increased Attack Damage",
      "5% increased Attack Speed",
      "+8 to Dexterity",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "1 situational in Offence" }));
    expect(lines()).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Offence" }));
    expect(lines()).toEqual(["+8 to Dexterity"]);
  });

  it("shows tucked and folded lines that the filter finds", () => {
    render(<TreeStats rows={list} changed={[]} preview={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Offence" }));
    fireEvent.change(screen.getByLabelText("Filter stats"), { target: { value: "recently" } });
    expect(lines()).toEqual(["10% increased Damage if you've killed recently"]);
  });

  it("tells which stat is pointed at, by pointer and keyboard, and locks one", () => {
    const onPoint = vi.fn();
    const onLock = vi.fn();
    render(<TreeStats rows={list} changed={[]} preview={null} onPoint={onPoint} onLock={onLock} />);
    const stat = screen.getByRole("button", { name: "+8 to Dexterity" });
    fireEvent.pointerEnter(stat);
    expect(onPoint).toHaveBeenLastCalledWith("+# to Dexterity");
    fireEvent.pointerLeave(stat);
    expect(onPoint).toHaveBeenLastCalledWith(null);
    fireEvent.focus(stat);
    expect(onPoint).toHaveBeenLastCalledWith("+# to Dexterity");
    fireEvent.click(stat);
    expect(onLock).toHaveBeenCalledWith("+# to Dexterity", true);
    fireEvent.keyDown(screen.getByRole("button", { name: /Dexterity/ }), { key: "L" });
    expect(onLock).toHaveBeenLastCalledWith("+# to Dexterity", false);
  });

  it("shows the gear a stat comes from, with all it says", () => {
    const sources = gearByStat(readPobBuild(SAMPLE_XML).equipped);
    render(
      <TreeStats
        rows={tally(["+39 to maximum Life"])}
        changed={[]}
        preview={null}
        sources={sources}
      />,
    );
    const stat = screen.getByRole("button", { name: "+39 to maximum Life" });
    window.innerWidth = 1400;
    stat.getBoundingClientRect = () => new DOMRect(1000, 300, 280, 24);
    fireEvent.pointerEnter(stat);
    const box = screen.getByRole("tooltip");
    expect(box).toHaveTextContent("Boots");
    expect(box).toHaveTextContent("+12% to Lightning Resistance");
    expect(within(box).getByText("+39 to maximum Life")).toHaveClass("text-gold");
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
