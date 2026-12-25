import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { compareTallies, tally } from "@poe2/engine";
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
