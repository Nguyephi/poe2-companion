import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket, open, receive } from "@/test/fake-helper";
import type { Optimize } from "@/lib/optimize-client";
import { passiveTree } from "@poe2/data/passive-tree";
import { SAMPLE_XML, storeSampleCharacter } from "@/test/pob";
import { Providers } from "@/test/providers";
import { PassiveTreeViewer } from "./passive-tree";

const draws = vi.hoisted(() => ({ clears: 0 }));

beforeEach(() => {
  localStorage.clear();
  draws.clears = 0;
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  // jsdom has no canvas: a context that only counts clears is enough to see that it redraws.
  const context = new Proxy({} as Record<string, unknown>, {
    get: (target, key: string) =>
      key in target
        ? target[key]
        : () => {
            if (key === "clearRect") draws.clears++;
          },
    set: (target, key: string, value) => ((target[key] = value), true),
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const show = (loadTree?: () => Promise<never>, optimize?: Optimize) =>
  render(
    <PassiveTreeViewer {...(loadTree ? { loadTree } : {})} {...(optimize ? { optimize } : {})} />,
    { wrapper: Providers },
  );
/**
 * The search box, once the map has drawn. The map draws and listens in an effect, which can run
 * after the page's text is already there.
 */
async function search() {
  const box = await screen.findByRole("searchbox", { name: "Search the tree" });
  if (screen.queryByLabelText(/Passive tree map/)) {
    await waitFor(() => expect(draws.clears).toBeGreaterThan(0));
  }
  return box;
}
const theMap = () => screen.getByLabelText(/Passive tree map/);
const tip = () => screen.getByRole("tooltip");
/** Searches and goes to the first match: the map centres on it, at 400 by 300 in the test's canvas. */
async function goTo(text: string) {
  const box = await search();
  fireEvent.change(box, { target: { value: text } });
  fireEvent.keyDown(box, { key: "Enter" });
}
const clickMap = (x = 400, y = 300) => {
  fireEvent.pointerDown(theMap(), { clientX: x, clientY: y, pointerId: 1, button: 0 });
  fireEvent.pointerUp(theMap(), { clientX: x, clientY: y, pointerId: 1, button: 0 });
};
const hoverMap = (x = 400, y = 300) =>
  fireEvent.pointerMove(theMap(), { clientX: x, clientY: y, pointerId: 1 });
const press = (key: string, extra = {}) => fireEvent.keyDown(document.body, { key, ...extra });
const drawer = () => screen.getByRole("dialog", { name: "Your builds" });
const openDrawer = () => fireEvent.click(screen.getByRole("button", { name: /^Your builds/ }));
/** Deletes a build from the drawer, and closes the drawer. */
const deleteBuild = (name: string) => {
  openDrawer();
  fireEvent.click(within(drawer()).getByRole("button", { name: `Delete ${name}` }));
  fireEvent.click(within(drawer()).getByRole("button", { name: `Really delete ${name}` }));
  fireEvent.click(within(drawer()).getByRole("button", { name: "Close" }));
};
const newTab = (name?: string) => {
  fireEvent.click(screen.getByRole("button", { name: "New planner" }));
  const box = screen.getByLabelText("Name the new tab");
  if (name !== undefined) fireEvent.change(box, { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: "Create tab" }));
};
/** Where another node is once the map is centred on one, at the zoom the search goes to. */
const onMap = (centre: { x: number; y: number }, other: { x: number; y: number }) => ({
  x: 400 + (other.x - centre.x) * 0.35,
  y: 300 + (other.y - centre.y) * 0.35,
});
const pointsUsed = () =>
  Number(/^(\d+) of 123/.exec(screen.getByTestId("plan-summary").textContent ?? "")?.[1]);
const openTab = (name: string) => fireEvent.click(screen.getByRole("tab", { name }));
const chooseClass = (value: string) =>
  fireEvent.change(screen.getByLabelText("Class"), { target: { value } });
/** A planner holding the character's own tree. */
async function planFromCharacter() {
  await search();
  openTab("Planner 1");
  fireEvent.click(screen.getByRole("button", { name: "Start from my character" }));
}

describe("Passive tree viewer", () => {
  it("shows that the tree is loading, then the search and the canvas", async () => {
    show();

    expect(screen.getByText("Loading the tree…")).toBeInTheDocument();
    await search();
    expect(screen.queryByText("Loading the tree…")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Passive tree map/)).toBeInTheDocument();
    expect(draws.clears).toBeGreaterThan(0);
  });

  it("says so when the tree cannot be loaded", async () => {
    show(() => Promise.reject(new Error("offline")));

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not be loaded/i);
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });

  it("counts what matches, and Enter goes to it and shows its text beside it", async () => {
    show();
    await goTo("zealot's oath");

    expect(screen.getByText(/^1 match\./)).toBeInTheDocument();
    expect(tip()).toHaveTextContent("Zealot's Oath");
    expect(tip()).toHaveTextContent("Keystone");
    expect(tip()).toHaveTextContent("Energy Shield does not Recharge");
    // Read out for those who cannot see the map.
    expect(screen.getByText(/1 of 1: Zealot's Oath, Keystone/)).toBeInTheDocument();
  });

  it("searches several stats at once, separated by commas, with a count for each", async () => {
    show();
    fireEvent.change(await search(), { target: { value: "attack speed, maximum life" } });
    expect(
      await screen.findByText(/\d+ matches \(attack speed \d+, maximum life \d+\)/),
    ).toBeInTheDocument();
  });

  it("goes to the next match with Enter, and back with Shift and Enter", async () => {
    show();
    await goTo("maximum life");
    const box = await search();
    expect(screen.getByText(/^1 of \d+: /)).toBeInTheDocument();
    fireEvent.keyDown(box, { key: "Enter" });
    expect(screen.getByText(/^2 of \d+: /)).toBeInTheDocument();
    fireEvent.keyDown(box, { key: "Enter", shiftKey: true });
    expect(screen.getByText(/^1 of \d+: /)).toBeInTheDocument();
  });

  it("shows only the search above the tree: no filters, legend, results or node panel", async () => {
    show();
    fireEvent.change(await search(), { target: { value: "life" } });
    expect(screen.queryByRole("button", { name: "Keystone" })).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Search results" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Selected node" })).not.toBeInTheDocument();
  });

  it("matches words anywhere in a node's text, and says when nothing matches", async () => {
    show();
    const box = await search();

    fireEvent.change(box, { target: { value: "maximum life" } });
    expect(await screen.findByText(/\d+ matches/)).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "xyzzy plugh" } });
    expect(await screen.findByText("No matches")).toBeInTheDocument();
  });

  it("opens on the character, with the most points a character can have to spend", async () => {
    storeSampleCharacter();
    show();
    await search();

    expect(screen.getByRole("tab", { name: "My character" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("plan-summary")).toHaveTextContent(
      /^[1-9]\d* of 123 points · \d of 8 ascendancy/,
    );
    expect(screen.queryByLabelText("Class")).not.toBeInTheDocument();
  });

  it("tries out points on the character without changing the character, and goes back", async () => {
    storeSampleCharacter();
    const stored = localStorage.getItem("poe2-character");
    show();
    await goTo("zealot's oath");
    const before = pointsUsed();
    clickMap();
    expect(pointsUsed()).toBeGreaterThan(before);
    expect(localStorage.getItem("poe2-character")).toBe(stored);

    fireEvent.click(screen.getByRole("button", { name: "Reset to my character" }));
    expect(pointsUsed()).toBe(before);
  });

  it("saves the tried-out character as a tab, once its name is confirmed", async () => {
    storeSampleCharacter();
    show();
    await goTo("zealot's oath");
    clickMap();
    const points = pointsUsed();

    fireEvent.click(screen.getByRole("button", { name: "Save as a new tab" }));
    const box = screen.getByLabelText("Save this tree as");
    expect(box).toHaveValue(`Shadow ${points} points`);
    expect(screen.queryByRole("tab", { name: "Oath test" })).not.toBeInTheDocument();
    fireEvent.change(box, { target: { value: "Oath test" } });
    fireEvent.click(screen.getByRole("button", { name: "Save tab" }));

    expect(screen.getByRole("tab", { name: "Oath test" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Class")).toHaveValue("Shadow");
    expect(pointsUsed()).toBe(points);
  });

  it("saves the tree as it is when the name is confirmed", async () => {
    show();
    await search();
    chooseClass("Shadow");
    fireEvent.click(screen.getByRole("button", { name: "Save as a new tab" }));
    await goTo("zealot's oath");
    clickMap();
    const points = pointsUsed();
    expect(points).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Save tab" }));
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(pointsUsed()).toBe(points);
  });

  it("drops the save form when another tab is opened, since it is a copy of this one", async () => {
    storeSampleCharacter();
    show();
    await search();
    fireEvent.click(screen.getByRole("button", { name: "Save as a new tab" }));
    openTab("Planner 1");
    expect(screen.queryByLabelText("Save this tree as")).not.toBeInTheDocument();
  });

  it("saves a copy for this visit even when the browser refuses to store it", async () => {
    storeSampleCharacter();
    show();
    await search();
    const points = pointsUsed();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    fireEvent.click(screen.getByRole("button", { name: "Save as a new tab" }));
    fireEvent.click(screen.getByRole("button", { name: "Save tab" }));
    expect(pointsUsed()).toBe(points);
  });

  it("stays on the character when a planner is deleted from there", async () => {
    storeSampleCharacter();
    show();
    await search();
    newTab();
    openTab("My character");
    deleteBuild("Planner 2");
    expect(screen.getByRole("tab", { name: "My character" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("gives focus back after renaming a tab or cancelling a new one", async () => {
    show();
    await search();
    const tab = () => screen.getByRole("tab", { name: "Planner 1" });
    for (const key of ["Escape", "Enter"]) {
      fireEvent.keyDown(tab(), { key: "F2" });
      fireEvent.keyDown(screen.getByLabelText(/^New name for/), { key });
      expect(tab()).toHaveFocus();
    }
    const plus = screen.getByRole("button", { name: "New planner" });
    fireEvent.click(plus);
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(plus).toHaveFocus();
  });

  it("ties the hover box to the map, for screen readers", async () => {
    show();
    await goTo("zealot's oath");
    expect(theMap()).toHaveAccessibleDescription(/Zealot's Oath.*Choose a class/);
  });

  it("makes no tab when the name is cancelled, and none without a name", async () => {
    show();
    await search();
    fireEvent.click(screen.getByRole("button", { name: "New planner" }));
    const box = screen.getByLabelText("Name the new tab");
    fireEvent.change(box, { target: { value: "  " } });
    expect(screen.getByRole("button", { name: "Create tab" })).toBeDisabled();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByLabelText("Name the new tab")).not.toBeInTheDocument();
    expect(screen.getAllByRole("tab")).toHaveLength(2);
  });

  it("renames a tab on a double click or F2, and keeps the name for the next visit", async () => {
    const view = show();
    await search();
    fireEvent.doubleClick(screen.getByRole("tab", { name: "Planner 1" }));
    const box = () => screen.getByLabelText(/^New name for/);
    fireEvent.change(box(), { target: { value: "Bow test" } });
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(screen.getByRole("tab", { name: "Bow test" })).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Bow test" }), { key: "F2" });
    fireEvent.change(box(), { target: { value: "Never mind" } });
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(screen.getByRole("tab", { name: "Bow test" })).toBeInTheDocument();

    view.unmount();
    show();
    await search();
    expect(screen.getByRole("tab", { name: "Bow test" })).toBeInTheDocument();
  });

  it("follows the character when PoB2 sends a newer build", async () => {
    storeSampleCharacter();
    show();
    await search();
    const summary = () => screen.getByTestId("plan-summary").textContent;
    const before = summary();

    open();
    const xml = SAMPLE_XML.replace(/nodes="[^"]*"/g, 'nodes=""');
    receive(
      JSON.stringify({ type: "build", name: "Newer", savedAt: "2027-01-01T00:00:00.000Z", xml }),
    );

    await waitFor(() => expect(summary()).not.toBe(before));
  });

  it("opens on a planner when there is no character, and points to Home from that tab", async () => {
    show();
    await search();
    expect(screen.getByRole("tab", { name: "Planner 1" })).toHaveAttribute("aria-selected", "true");

    openTab("My character");
    expect(screen.getByRole("link", { name: /Home/ })).toHaveAttribute("href", "/");
    expect(screen.queryByLabelText(/Passive tree map/)).not.toBeInTheDocument();
  });

  it("adds and deletes planners, each with its own class", async () => {
    show();
    await search();
    chooseClass("Shadow");

    newTab();
    expect(screen.getByRole("tab", { name: "Planner 2" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Class")).toHaveValue("");

    openTab("Planner 1");
    expect(screen.getByLabelText("Class")).toHaveValue("Shadow");
    openDrawer();
    fireEvent.click(screen.getByRole("button", { name: "Delete Planner 1" }));
    expect(screen.getByRole("tab", { name: "Planner 1" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Really delete Planner 1" }));
    expect(screen.queryByRole("tab", { name: "Planner 2" })).toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: "Planner 1", selected: false }),
    ).not.toBeInTheDocument();
  });

  it("stays on the planner when a first character arrives", async () => {
    show();
    await search();
    open();
    receive(
      JSON.stringify({
        type: "build",
        name: "New",
        savedAt: "2027-01-01T00:00:00.000Z",
        xml: SAMPLE_XML,
      }),
    );
    await act(async () => {});
    expect(screen.getByRole("tab", { name: "Planner 1" })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps undo when another tab is looked at and back", async () => {
    storeSampleCharacter();
    show();
    await planFromCharacter();
    openTab("My character");
    openTab("Planner 1");
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
  });

  it("can undo copying a character over a plan saved for its class", async () => {
    storeSampleCharacter();
    localStorage.setItem("poe2-tree-plan:planner:1:Shadow", JSON.stringify({ nodes: [] }));
    show();
    await planFromCharacter();
    const summary = () => screen.getByTestId("plan-summary").textContent ?? "";
    expect(summary()).toMatch(/^[1-9]/);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(summary()).toMatch(/^0 of 123/);
  });

  it("offers only ascendancies the tree has nodes for, and says search leaves them out", async () => {
    show();
    await search();
    chooseClass("Witch");
    expect(screen.queryByRole("option", { name: "Abyssal Lich" })).not.toBeInTheDocument();
    fireEvent.change(await search(), { target: { value: "xyzzy plugh" } });
    expect(screen.getByText(/once you choose an ascendancy/)).toBeInTheDocument();
  });

  it("puts the tabs right above the map", async () => {
    show();
    await search();
    const bar = screen.getByTestId("tree-tabs");
    expect(bar.nextElementSibling).toContainElement(screen.getByLabelText(/Passive tree map/));
  });

  it("deletes a planner that is not open without leaving the one that is", async () => {
    show();
    await search();
    openDrawer();
    expect(screen.queryByRole("button", { name: /^Delete/ })).not.toBeInTheDocument();
    openDrawer();
    newTab();
    deleteBuild("Planner 1");

    expect(screen.queryByRole("tab", { name: "Planner 1" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Planner 2" })).toHaveAttribute("aria-selected", "true");
  });

  it("starts a plan for another class from the character's tab", async () => {
    storeSampleCharacter();
    show();
    await search();
    const another = () => screen.getByRole("button", { name: "Plan another class" });
    fireEvent.click(another());
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(another()).toHaveFocus();
    fireEvent.click(another());
    fireEvent.click(screen.getByRole("button", { name: "Create tab" }));
    chooseClass("Witch");
    expect(screen.getByLabelText("Ascendancy")).toBeEnabled();
    chooseClass("Marauder");
    expect(screen.getByLabelText("Ascendancy")).toBeDisabled();
    expect(screen.getByRole("option", { name: "None in the game yet" })).toBeInTheDocument();
  });

  it("keeps a clicked stat lit until it is stopped, searched past, or gone", async () => {
    storeSampleCharacter();
    show();
    const box = await search();
    const stat = () => screen.getByRole("button", { name: "46% increased Attack Damage" });
    const stop = () => screen.queryByRole("button", { name: /^Unlock / });
    fireEvent.click(stat());
    expect(stat()).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("plan-notice")).toHaveTextContent(/^From \d+ nodes?\. \d+ other/);
    fireEvent.click(stop()!);
    expect(stat()).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(stat());
    fireEvent.change(box, { target: { value: "life" } });
    expect(stop()).not.toBeInTheDocument();

    openTab("Planner 1");
    fireEvent.click(screen.getByRole("button", { name: "Start from my character" }));
    fireEvent.click(await screen.findByRole("button", { name: "46% increased Attack Damage" }));
    expect(stop()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear plan" }));
    expect(stop()).not.toBeInTheDocument();
  });

  it("locks several stats with a right-click, and unlocks them one by one or together", async () => {
    storeSampleCharacter();
    show();
    await search();
    const stat = (name: string) => screen.getByRole("button", { name });
    const attack = "46% increased Attack Damage";
    const other = within(screen.getByRole("group", { name: "Stat totals" }))
      .getAllByRole("button", { pressed: false })
      .map((b) => b.textContent)
      .find((text) => text !== attack)!;
    const locked = () =>
      within(screen.queryByRole("list", { name: "Locked stats" }) ?? document.createElement("ul"))
        .queryAllByRole("button")
        .map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(fireEvent.contextMenu(stat(attack))).toBe(false);
    fireEvent.contextMenu(stat(other));
    expect(stat(attack)).toHaveAttribute("aria-pressed", "true");
    expect(stat(other)).toHaveAttribute("aria-pressed", "true");
    expect(stat(attack).style.borderColor).not.toBe(stat(other).style.borderColor);
    expect(locked()).toEqual([`Unlock ${attack}`, `Unlock ${other}`, "Unlock all stats"]);

    fireEvent.contextMenu(stat(attack));
    expect(locked()).toEqual([`Unlock ${other}`]);
    // L goes to the stat pointed at, not to a node picked before.
    fireEvent.pointerEnter(stat(attack));
    fireEvent.keyDown(document.body, { key: "l" });
    expect(locked()).toHaveLength(3);
    // Also while another stat has the focus, as after a click on it.
    stat(other).focus();
    fireEvent.pointerEnter(stat(attack));
    fireEvent.keyDown(stat(other), { key: "l" });
    expect(locked()).toEqual([`Unlock ${other}`]);
    // And with the pointer elsewhere, on the one that has the focus.
    fireEvent.pointerLeave(stat(attack));
    fireEvent.keyDown(stat(other), { key: "l" });
    expect(locked()).toEqual([]);
    fireEvent.contextMenu(stat(attack));
    fireEvent.contextMenu(stat(other));
    fireEvent.click(screen.getByRole("button", { name: `Unlock ${other}` }));
    expect(screen.getByRole("button", { name: `Unlock ${attack}` })).toHaveFocus();
    fireEvent.contextMenu(stat(other));
    fireEvent.click(screen.getByRole("button", { name: "Unlock all stats" }));
    expect(locked()).toEqual([]);
  });

  it("keeps a gear stat locked while the gear is left out", async () => {
    storeSampleCharacter();
    show();
    await search();
    const names = () =>
      within(screen.getByRole("group", { name: "Stat totals" }))
        .getAllByRole("button", { pressed: false })
        .map((b) => b.textContent!);
    const add = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    const tree = names();
    const keyOf = (text: string) => text.replace(/[\d.+-]+/g, "#");
    add("With gear");
    const gear = names().find((text) => !tree.some((t) => keyOf(t) === keyOf(text)))!;
    fireEvent.contextMenu(screen.getByRole("button", { name: gear }));
    add("Tree only");
    fireEvent.contextMenu(screen.getByRole("button", { name: tree[0]! }));
    add("With gear");
    expect(screen.getByRole("button", { name: gear })).toHaveAttribute("aria-pressed", "true");
  });

  it("tells the other pages which class is open", async () => {
    show();
    await search();
    chooseClass("Witch");
    expect(localStorage.getItem("poe2-backdrop-active")).toBe("Witch:0");
    chooseClass("Shadow");
    expect(localStorage.getItem("poe2-backdrop-active")).toBe("Shadow:0");
  });

  it("closes a tab without losing the build, and opens it again from the drawer", async () => {
    show();
    await search();
    expect(screen.queryByRole("button", { name: /^Close/ })).not.toBeInTheDocument();
    chooseClass("Shadow");
    newTab("Bow test");
    openTab("Planner 1");
    fireEvent.click(screen.getByRole("button", { name: "Close Planner 1" }));

    expect(screen.queryByRole("tab", { name: "Planner 1" })).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Bow test" })).toHaveAttribute("aria-selected", "true");

    openDrawer();
    fireEvent.click(within(drawer()).getByRole("button", { name: "Open Planner 1" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Planner 1" })).toHaveFocus();
    expect(screen.getByLabelText("Class")).toHaveValue("Shadow");
  });

  it("does not delete a build when Enter is held on its button", async () => {
    show();
    await search();
    newTab();
    openDrawer();
    const trash = within(drawer()).getByRole("button", { name: "Delete Planner 2" });
    expect(fireEvent.keyDown(trash, { key: "Enter" })).toBe(true);
    expect(fireEvent.keyDown(trash, { key: "Enter", repeat: true })).toBe(false);
  });

  it("takes over builds made or deleted in another window", async () => {
    show();
    await search();
    newTab("Mine");
    const elsewhere = (list: object[]) => {
      localStorage.setItem("poe2-tree-planners", JSON.stringify(list));
      fireEvent(window, new StorageEvent("storage", { key: "poe2-tree-planners" }));
    };
    const build = (id: number, name: string) => ({ id, name, className: "", ascendancy: "" });
    elsewhere([build(1, "First"), build(2, "Mine"), build(3, "Theirs")]);
    expect(screen.getByRole("tab", { name: "Mine" })).toHaveAttribute("aria-selected", "true");
    newTab("Next");
    expect(localStorage.getItem("poe2-tree-planners")).toContain("Theirs");

    elsewhere([build(1, "First")]);
    expect(screen.getByRole("tab", { name: "First" })).toHaveAttribute("aria-selected", "true");
  });

  it("does not write an old plan over the one another window saved", async () => {
    show();
    await search();
    chooseClass("Witch");
    chooseClass("Shadow");
    const key = "poe2-tree-plan:planner:1:Witch";
    const theirs = JSON.stringify({ nodes: [1, 2, 3], base: [] });
    localStorage.setItem(key, theirs);
    fireEvent(window, new StorageEvent("storage", { key }));
    chooseClass("Witch");
    expect(localStorage.getItem(key)).toBe(theirs);
  });

  it("closes only the edit form on Escape, and leaves other text boxes their own", async () => {
    show();
    await search();
    // In the app React listens on the document itself, so stopping an event does not keep it from
    // the drawer's own listener there.
    const escape = (element: HTMLElement) => {
      const event = createEvent.keyDown(element, { key: "Escape" });
      event.stopPropagation = () => undefined;
      fireEvent(element, event);
    };
    openDrawer();
    fireEvent.click(within(drawer()).getByRole("button", { name: "Edit Planner 1" }));
    // A browser lets React take the button away before the drawer's listener runs.
    const cancel = within(drawer()).getByRole("button", { name: "Cancel" });
    const gone = vi.spyOn(HTMLElement.prototype, "contains").mockReturnValue(false);
    escape(cancel);
    gone.mockRestore();
    expect(within(drawer()).queryByLabelText("Name")).not.toBeInTheDocument();
    expect(drawer()).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole("tab", { name: "Planner 1" }), { key: "F2" });
    escape(screen.getByLabelText(/^New name for/));
    expect(drawer()).toBeInTheDocument();
  });

  it("drops the save form when the build it copies is deleted", async () => {
    show();
    await search();
    newTab("Copied");
    chooseClass("Witch");
    fireEvent.click(screen.getByRole("button", { name: "Save as a new tab" }));
    deleteBuild("Copied");
    expect(screen.queryByLabelText("Save this tree as")).not.toBeInTheDocument();
  });

  it("closes the drawer on Escape from the tree as well", async () => {
    show();
    await search();
    openDrawer();
    press("Escape");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("puts a new build in the character's season, and lets the user change it", async () => {
    storeSampleCharacter();
    show();
    await search();
    newTab("Bow test");
    openDrawer();
    const season = within(drawer()).getByRole("region", { name: "Conquerors of Wraeclast" });
    fireEvent.click(within(season).getByRole("button", { name: "Edit Bow test" }));
    fireEvent.change(within(drawer()).getByLabelText("Season"), { target: { value: "Next" } });
    fireEvent.click(within(drawer()).getByRole("button", { name: "Save" }));
    expect(
      within(within(drawer()).getByRole("region", { name: "Next" })).getByText("Bow test"),
    ).toBeInTheDocument();
    expect(
      within(within(drawer()).getByRole("region", { name: "No season" })).getByText("Planner 1"),
    ).toBeInTheDocument();
  });

  it("pins favourites, searches, and closes the drawer on Escape", async () => {
    show();
    await search();
    newTab("Bow test");
    openDrawer();
    const box = within(drawer()).getByRole("searchbox", { name: "Search your builds" });
    expect(box).toHaveFocus();
    fireEvent.click(within(drawer()).getByRole("button", { name: "Favourite Bow test" }));
    expect(
      within(within(drawer()).getByRole("region", { name: "Favourites" })).getByText("Bow test"),
    ).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "planner" } });
    expect(within(drawer()).queryByText("Bow test")).not.toBeInTheDocument();
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(within(drawer()).getByText(/No build matches/)).toBeInTheDocument();
    fireEvent.keyDown(box, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Your builds/ })).toHaveFocus();
  });

  it("shows in the hover box how the stats would change, and again after a click", async () => {
    show();
    await search();
    chooseClass("Shadow");
    await goTo("zealot's oath");
    hoverMap();
    expect(within(tip()).getByText("Stats if you allocate")).toBeInTheDocument();
    expect(within(tip()).getAllByRole("listitem").length).toBeGreaterThan(0);

    clickMap();
    expect(within(tip()).getByText("Stats if you remove")).toBeInTheDocument();
  });

  it("leaves focus on the dropdown after the open tab was clicked", async () => {
    show();
    await search();
    openTab("Planner 1");
    const picker = screen.getByLabelText("Class");
    act(() => picker.focus());
    chooseClass("Shadow");
    expect(screen.getByLabelText("Class")).toHaveFocus();
  });

  it("does not delete a planner on a double click", async () => {
    show();
    await search();
    newTab();
    openDrawer();
    const trash = () => within(drawer()).getByRole("button", { name: /delete Planner 2$/i });
    fireEvent.click(trash(), { detail: 1 });
    fireEvent.click(trash(), { detail: 2 });
    expect(screen.getByRole("tab", { name: "Planner 2" })).toBeInTheDocument();
  });

  it("moves between tabs with the arrow keys", async () => {
    show();
    await search();
    fireEvent.keyDown(screen.getByRole("tab", { name: "Planner 1" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "My character" })).toHaveFocus();
  });

  it("chooses a class in the middle of the map, then an ascendancy, and takes it away", async () => {
    show();
    await search();
    expect(screen.getByLabelText("Ascendancy")).toBeDisabled();
    chooseClass("Shadow");
    const pick = (value: string) =>
      fireEvent.change(screen.getByLabelText("Ascendancy"), { target: { value } });
    pick("Assassin");
    expect(screen.getByLabelText("Ascendancy")).toHaveValue("Assassin");
    pick("");
    expect(screen.getByLabelText("Ascendancy")).toHaveValue("");
  });

  it("shows a node's stats beside the pointer while it is over the node", async () => {
    show();
    await goTo("zealot's oath");
    fireEvent.pointerLeave(theMap());
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    hoverMap(401, 301);
    expect(tip()).toHaveTextContent("Zealot's Oath");
    expect(tip()).toHaveTextContent("Energy Shield does not Recharge");

    fireEvent.pointerLeave(theMap());
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("zooms with buttons and the keyboard, and redraws", async () => {
    show();
    await search();
    const before = draws.clears;

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset view" }));
    expect(draws.clears).toBeGreaterThan(before);

    const map = screen.getByLabelText(/Passive tree map/);
    const mid = draws.clears;
    act(() => map.focus());
    fireEvent.keyDown(map, { key: "ArrowLeft" });
    fireEvent.keyDown(map, { key: "+" });
    expect(draws.clears).toBeGreaterThan(mid);
  });

  describe("pointer and keyboard on the map", () => {
    const map = theMap;
    const pointer = (
      type: "pointerDown" | "pointerUp" | "pointerMove",
      x: number,
      y: number,
      extra = {},
    ) => fireEvent[type](map(), { clientX: x, clientY: y, pointerId: 1, button: 0, ...extra });

    it("does nothing on empty space", async () => {
      show();
      await search();
      chooseClass("Shadow");
      await goTo("zealot's oath");
      clickMap(5, 5);
      expect(pointsUsed()).toBe(0);
      expect(screen.getByTestId("plan-notice")).toHaveTextContent("");
    });

    it("does not allocate after a drag, nor on a right click", async () => {
      show();
      await search();
      chooseClass("Shadow");
      await goTo("zealot's oath");
      pointer("pointerDown", 400, 300);
      pointer("pointerMove", 460, 300);
      pointer("pointerUp", 460, 300);
      expect(pointsUsed()).toBe(0);

      pointer("pointerDown", 460, 300, { button: 2 });
      pointer("pointerUp", 460, 300, { button: 2 });
      expect(pointsUsed()).toBe(0);
    });

    it("keeps the scroll for zooming, and leaves the browser's own zoom keys alone", async () => {
      show();
      await search();

      const wheel = new WheelEvent("wheel", { deltaY: -100, cancelable: true, bubbles: true });
      map().dispatchEvent(wheel);
      expect(wheel.defaultPrevented).toBe(true);

      expect(fireEvent.keyDown(map(), { key: "+", ctrlKey: true })).toBe(true);
      expect(fireEvent.keyDown(map(), { key: "+" })).toBe(false);
    });

    it("allocates and removes the found node with Enter on the map", async () => {
      show();
      await search();
      chooseClass("Shadow");
      await goTo("zealot's oath");
      fireEvent.keyDown(map(), { key: "Enter" });
      const path = pointsUsed();
      expect(path).toBeGreaterThan(0);
      fireEvent.keyDown(map(), { key: "Enter" });
      expect(pointsUsed()).toBe(path - 1);
    });
  });

  it("announces the loading text", () => {
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading the tree…");
  });

  describe("planning", () => {
    const click = clickMap;
    const notice = () => screen.getByTestId("plan-notice");
    const used = pointsUsed;
    const pickZealot = () => goTo("zealot's oath");

    it("allocates the path to a node by clicking it, and counts the points", async () => {
      storeSampleCharacter();
      show();
      await planFromCharacter();
      await pickZealot();
      const before = used();

      click(400, 300);

      expect(notice()).toHaveTextContent(/Allocated \d+ nodes?/);
      expect(used()).toBeGreaterThan(before);
    });

    it("removes it on a second click, and says how many points that refunds", async () => {
      storeSampleCharacter();
      show();
      await planFromCharacter();
      await pickZealot();
      click(400, 300);
      const path = used();
      click(400, 300);

      expect(notice()).toHaveTextContent(/Removed 1 node, refunding 1 point/);
      expect(used()).toBe(path - 1);
    });

    describe("locking a node", () => {
      /** A planner with the way to Zealot's Oath allocated and the node locked. */
      async function lockZealot() {
        show();
        await search();
        chooseClass("Shadow");
        await pickZealot();
        hoverMap();
        press("l");
      }

      it("allocates and locks the hovered node with L, and keeps it from a click", async () => {
        await lockZealot();
        const path = used();
        expect(path).toBeGreaterThan(0);
        expect(notice()).toHaveTextContent(/Locked Zealot's Oath, allocating \d+ nodes/);
        expect(tip()).toHaveTextContent(/Locked\. Press L or right-click to unlock/);

        // The node under the pointer, also while a stat has the focus.
        const stat = within(screen.getByRole("group", { name: "Stat totals" })).getAllByRole(
          "button",
          { pressed: false },
        )[0]!;
        fireEvent.keyDown(stat, { key: "l" });
        expect(notice()).toHaveTextContent(/^Unlocked Zealot/);
        expect(stat).toHaveAttribute("aria-pressed", "false");
        fireEvent.keyDown(stat, { key: "l" });
        expect(tip()).toHaveTextContent(/Locked\. Press L/);

        click();
        expect(used()).toBe(path);
        expect(notice()).toHaveTextContent(/This node is locked/);
      });

      it("does not remove a node on the way to the locked one, until that is unlocked", async () => {
        await lockZealot();
        const path = used();
        // Its neighbour on the way there.
        const oath = passiveTree.nodes.find((n) => n.name === "Zealot's Oath");
        const saved = JSON.parse(
          localStorage.getItem("poe2-tree-plan:planner:1:Shadow") ?? "{}",
        ) as {
          nodes: number[];
        };
        const before = passiveTree.nodes.find(
          (n) => oath?.links.includes(n.id) && saved.nodes.includes(n.id),
        );
        if (!oath || !before) throw new Error("no way to Zealot's Oath");
        const { x, y } = onMap(oath, before);
        click(x, y);

        expect(used()).toBe(path);
        expect(notice()).toHaveTextContent(/Zealot's Oath is locked and needs this node/);
        hoverMap(x, y);
        expect(tip()).toHaveTextContent(/Zealot's Oath is locked and needs this node/);

        hoverMap();
        press("l");
        click(x, y);
        expect(used()).toBe(path - 2);
      });

      it("unlocks with L again, and locks with a right click", async () => {
        await lockZealot();
        press("l");
        expect(notice()).toHaveTextContent("Unlocked Zealot's Oath.");
        fireEvent.contextMenu(theMap(), { clientX: 400, clientY: 300 });
        expect(notice()).toHaveTextContent(/^Locked Zealot's Oath/);
      });

      it("does not lock while typing, and undoes with Ctrl and Z", async () => {
        await lockZealot();
        const said = notice().textContent;
        fireEvent.keyDown(await search(), { key: "l" });
        expect(notice()).toHaveTextContent(said ?? "");
        press("z", { ctrlKey: true });
        expect(used()).toBe(0);
      });
    });

    it("keeps a planner's tree for the next visit", async () => {
      storeSampleCharacter();
      const view = show();
      await planFromCharacter();
      await pickZealot();
      click(400, 300);
      const path = used();

      view.unmount();
      show();
      await search();
      openTab("Planner 1");
      expect(used()).toBe(path);
    });

    it("undoes, and clears the plan", async () => {
      storeSampleCharacter();
      show();
      await planFromCharacter();
      await pickZealot();
      const before = used();

      click(400, 300);
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      expect(notice()).toHaveTextContent(/Undid/);
      expect(used()).toBe(before);

      fireEvent.click(screen.getByRole("button", { name: "Clear plan" }));
      expect(used()).toBe(0);
    });

    describe("the stats panel", () => {
      const panel = () => screen.getByRole("region", { name: "Stats" });

      it("says the numbers are the tree's own, and that nothing is allocated yet", async () => {
        show();
        await search();
        expect(panel()).toHaveTextContent(/gear, level and skills are not included/i);
        expect(panel()).toHaveTextContent("No stats from the allocated nodes.");
      });

      it("adds up the character's nodes, and shows what the plan changed", async () => {
        storeSampleCharacter();
        show();
        await planFromCharacter();
        await pickZealot();
        expect(within(panel()).getAllByRole("listitem").length).toBeGreaterThan(5);

        click(400, 300);

        const changed = within(panel()).getByRole("list", {
          name: "Changed against your character",
        });
        expect(changed).toHaveTextContent(/[+-]\d/);
      });

      it("adds the character's gear when asked, for every tab", async () => {
        storeSampleCharacter();
        show();
        await search();
        const lines = () =>
          within(screen.getByRole("group", { name: "Stat totals" })).getAllByRole("listitem")
            .length;
        const treeOnly = lines();
        fireEvent.click(screen.getByRole("button", { name: "With gear", pressed: false }));
        expect(lines()).toBeGreaterThan(treeOnly);
        expect(screen.getByRole("region", { name: "Stats" })).toHaveTextContent(/equipped gear/);

        openTab("Planner 1");
        expect(screen.getByRole("button", { name: "With gear" })).toHaveAttribute(
          "aria-pressed",
          "true",
        );
      });

      it("offers no gear without a character", async () => {
        show();
        await search();
        expect(screen.queryByRole("button", { name: "With gear" })).not.toBeInTheDocument();
      });

      it("filters the stats by words, and says when none match", async () => {
        storeSampleCharacter();
        show();
        await search();
        const filter = within(panel()).getByLabelText("Filter stats");
        fireEvent.change(filter, { target: { value: "nothing like this xyz" } });
        expect(panel()).toHaveTextContent("No stats match.");

        fireEvent.change(filter, { target: { value: "increased" } });
        expect(panel()).not.toHaveTextContent("No stats match.");
      });

      it("tells what the hovered or selected node would change", async () => {
        storeSampleCharacter();
        show();
        await planFromCharacter();
        await pickZealot();
        hoverMap(402, 301);
        const list = within(panel()).getByRole("list", { name: "If you click this node" });
        expect(list).toHaveTextContent(/\(\+\d|\(gained\)/);
      });
    });

    describe("filling the tree", () => {
      /** An optimizer that answers at once with a fixed set, and records what it was asked. */
      const fake = (allocated: number[]) => {
        const asked: Parameters<Optimize>[0][] = [];
        const optimize: Optimize = (input) => {
          asked.push(input);
          return {
            result: Promise.resolve({
              allocated,
              score: 12.5,
              main: allocated.length,
              ascendancy: 0,
            }),
            cancel: () => {},
          };
        };
        return { optimize, asked };
      };
      const openFill = () =>
        fireEvent.click(screen.getByRole("button", { name: /Fill the tree for me/ }));
      const fill = () => screen.getByRole("button", { name: "Fill the tree" });
      const classStart = () => {
        const start = passiveTree.nodes.find((n) => n.classStart?.includes(0));
        if (!start) throw new Error("no class start");
        return start;
      };

      /** A node a few steps from the class start with a name no other node has, and the way there. */
      const nearby = () => {
        const seen = new Map<string, number>();
        for (const n of passiveTree.nodes) seen.set(n.name, (seen.get(n.name) ?? 0) + 1);
        const from = new Map<number, number[]>([[classStart().id, []]]);
        const queue = [classStart().id];
        for (let at = 0; at < queue.length; at++) {
          const id = queue[at] as number;
          const node = passiveTree.nodes.find((n) => n.id === id);
          for (const next of node?.links ?? []) {
            const target = passiveTree.nodes.find((n) => n.id === next);
            if (
              !target ||
              from.has(next) ||
              target.ascendancy ||
              target.classStart ||
              target.blighted
            )
              continue;
            from.set(next, [...(from.get(id) ?? []), next]);
            queue.push(next);
            if (target.name && seen.get(target.name) === 1)
              return { node: target, path: from.get(next) ?? [] };
          }
        }
        throw new Error("no uniquely named node near the start");
      };

      it("needs a class first, then asks for the points and stats that were chosen", async () => {
        const { optimize, asked } = fake([]);
        show(undefined, optimize);
        await search();
        const toggle = screen.getByRole("button", { name: /Fill the tree for me/ });
        expect(toggle).toHaveAttribute("aria-expanded", "false");
        openFill();
        expect(fill()).toBeDisabled();

        chooseClass(passiveTree.classes[0]?.name ?? "");
        fireEvent.change(screen.getByLabelText("Points to spend"), { target: { value: "40" } });
        fireEvent.click(fill());

        await waitFor(() => expect(asked).toHaveLength(1));
        expect(asked[0]?.budget.main).toBe(40);
        expect(asked[0]?.roots).toContain(classStart().id);
        expect(Object.keys(asked[0]?.objective ?? {}).length).toBeGreaterThan(0);
      });

      it("puts the result in the plan, says what it did, and undo takes it back", async () => {
        const { node: wanted, path } = nearby();
        void wanted;
        const { optimize } = fake(path);
        show(undefined, optimize);
        await search();
        openFill();
        chooseClass(passiveTree.classes[0]?.name ?? "");
        fireEvent.click(fill());

        await waitFor(() =>
          expect(screen.getByTestId("plan-summary")).toHaveTextContent(
            new RegExp(`^${path.length} of 123`),
          ),
        );
        expect(
          screen.getByText(new RegExp(`Filled: ${path.length} points? and`)),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(screen.getByTestId("plan-summary")).toHaveTextContent(/^0 of 123/);
      });

      it("needs a weight before it will fill for your own stats", async () => {
        const { optimize } = fake([]);
        show(undefined, optimize);
        await search();
        openFill();
        chooseClass(passiveTree.classes[0]?.name ?? "");
        fireEvent.change(screen.getByLabelText("Maximize"), { target: { value: "custom" } });
        expect(fill()).toBeDisabled();

        fireEvent.change(screen.getByLabelText("Find a stat to weigh"), {
          target: { value: "attack speed" },
        });
        const first = within(screen.getByRole("list", { name: "Stats to weigh" })).getAllByRole(
          "combobox",
        )[0];
        if (!first) throw new Error("no stat listed");
        fireEvent.change(first, { target: { value: "3" } });
        expect(fill()).toBeEnabled();
      });

      it("says so when the search is cancelled or fails, and fills nothing", async () => {
        let cancel = () => {};
        const hanging: Optimize = () => {
          let settle: (value: null) => void = () => {};
          const result = new Promise<null>((resolve) => {
            settle = resolve;
          });
          cancel = () => settle(null);
          return { result, cancel };
        };
        show(undefined, hanging);
        await search();
        openFill();
        chooseClass(passiveTree.classes[0]?.name ?? "");
        fireEvent.click(fill());
        expect(screen.getByRole("button", { name: "Searching…" })).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        await waitFor(() =>
          expect(screen.getByTestId("plan-notice")).toHaveTextContent("cancelled"),
        );
        expect(screen.getByTestId("plan-summary")).toHaveTextContent(/^0 of 123/);
        void cancel;
      });

      it("ignores an answer that arrives after the class was changed", async () => {
        let answer: (value: {
          allocated: number[];
          score: number;
          main: number;
          ascendancy: number;
        }) => void = () => {};
        const slow: Optimize = () => ({
          result: new Promise((resolve) => {
            answer = resolve;
          }),
          cancel: () => {},
        });
        show(undefined, slow);
        await search();
        openFill();
        chooseClass(passiveTree.classes[0]?.name ?? "");
        fireEvent.click(fill());
        chooseClass(passiveTree.classes[1]?.name ?? "");
        await act(async () =>
          answer({ allocated: [nearby().node.id], score: 1, main: 1, ascendancy: 0 }),
        );
        expect(screen.getByTestId("plan-summary")).toHaveTextContent(/^0 of 123/);
        expect(screen.queryByText(/^Filled:/)).not.toBeInTheDocument();
      });

      it("keeps the plan when the result would drop a node locked while it searched", async () => {
        let answer: (value: {
          allocated: number[];
          score: number;
          main: number;
          ascendancy: number;
        }) => void = () => {};
        const slow: Optimize = () => ({
          result: new Promise((resolve) => {
            answer = resolve;
          }),
          cancel: () => {},
        });
        show(undefined, slow);
        await search();
        openFill();
        chooseClass("Shadow");
        fireEvent.click(fill());
        await goTo("zealot's oath");
        press("l");
        const points = pointsUsed();
        await act(async () => answer({ allocated: [], score: 1, main: 0, ascendancy: 0 }));
        expect(pointsUsed()).toBe(points);
        expect(screen.getByTestId("plan-notice")).toHaveTextContent(/would drop a locked node/);
      });

      describe("as an Oracle, whose Unseen Path unlocks nodes of the main tree", () => {
        const UNSEEN = 5571;
        const gated = passiveTree.nodes.filter((n) => n.unlock?.nodes.includes(UNSEEN));
        const start = async (nodes: number[], locked: number[]) => {
          const { optimize, asked } = fake([]);
          localStorage.setItem(
            "poe2-tree-planners",
            JSON.stringify([{ id: 1, className: "Druid", ascendancy: "Oracle" }]),
          );
          localStorage.setItem(
            "poe2-tree-plan:planner:1:Druid",
            JSON.stringify({ nodes, locked, base: [] }),
          );
          show(undefined, optimize);
          await search();
          openFill();
          fireEvent.click(fill());
          return asked;
        };
        const offered = (asked: Parameters<Optimize>[0][]) =>
          asked[0]?.nodes.filter((n) => gated.some((g) => g.id === n.id)).length;
        const oracle = passiveTree.nodes
          .filter((n) => n.ascendancy === "Druid1" && n.kind !== "mastery")
          .map((n) => n.id);

        it("offers those only when the Unseen Path is locked, so sure to stay", async () => {
          expect(offered(await start(oracle, []))).toBe(0);
        });
        it("offers them when it is locked", async () => {
          expect(offered(await start(oracle, [UNSEEN]))).toBeGreaterThan(100);
        });
        it("does not fill while a locked node waits for the Unseen Path", async () => {
          const id = gated.find((n) => n.name)?.id as number;
          const asked = await start([id], [id]);
          expect(asked).toHaveLength(0);
          expect(screen.getByTestId("plan-notice")).toHaveTextContent(/Unlock it to fill/);
        });
      });

      it("asks to keep the locked nodes, and only for nodes a plan may hold", async () => {
        const { node: wanted, path } = nearby();
        const { optimize, asked } = fake(path);
        show(undefined, optimize);
        await search();
        openFill();
        chooseClass(passiveTree.classes[0]?.name ?? "");
        await goTo(wanted.name);
        press("l");
        fireEvent.click(fill());
        await waitFor(() => expect(asked).toHaveLength(1));

        expect(asked[0]?.pinned).toEqual([wanted.id]);
        const ids = new Set(asked[0]?.nodes.map((n) => n.id));
        expect(asked[0]?.nodes.some((n) => (n as { kind?: string }).kind === "mastery")).toBe(
          false,
        );
        for (const n of asked[0]?.nodes ?? []) for (const to of n.links) expect(ids).toContain(to);
      });
    });

    it("leaves out nodes that can never be allocated", async () => {
      const names = new Map<string, number>();
      for (const node of passiveTree.nodes) names.set(node.name, (names.get(node.name) ?? 0) + 1);
      const blighted = passiveTree.nodes.find((n) => n.blighted && names.get(n.name) === 1);
      if (!blighted) throw new Error("no uniquely named blighted node");
      show();
      await search();
      chooseClass("Shadow");
      fireEvent.change(await search(), { target: { value: blighted.name } });
      expect(screen.getByText(/^No matches/)).toBeInTheDocument();
    });

    it("needs a class first, and then plans from its start", async () => {
      show();
      await search();
      expect(screen.getByText(/Choose a class/)).toBeInTheDocument();

      chooseClass("Shadow");
      await pickZealot();
      click(400, 300);

      expect(used()).toBeGreaterThan(0);
    });
  });

  it("writes nothing to the console", async () => {
    const spy = vi.spyOn(console, "error");
    show();
    fireEvent.change(await search(), { target: { value: "life" } });
    expect(await screen.findByText(/\d+ matches/)).toBeInTheDocument();

    expect(spy).not.toHaveBeenCalled();
  });
});
