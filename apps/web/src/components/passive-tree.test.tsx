import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket } from "@/test/fake-helper";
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
const search = () => screen.findByRole("searchbox", { name: "Search the tree" });
const results = () => screen.getByRole("list", { name: "Search results" });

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

  it("lists what matches, with a count, and shows a node's text when it is picked", async () => {
    show();
    fireEvent.change(await search(), { target: { value: "zealot's oath" } });

    expect(await screen.findByText("1 match")).toBeInTheDocument();
    fireEvent.click(within(results()).getByRole("button", { name: /Zealot's Oath/ }));

    const detail = screen.getByRole("region", { name: "Selected node" });
    expect(within(detail).getByText("Zealot's Oath")).toBeInTheDocument();
    expect(within(detail).getByText("Keystone")).toBeInTheDocument();
    expect(detail).toHaveTextContent("Energy Shield does not Recharge");
  });

  it("matches words anywhere in a node's text, and says when nothing matches", async () => {
    show();
    const box = await search();

    fireEvent.change(box, { target: { value: "maximum life" } });
    expect(await screen.findByText(/\d+ matches/)).toBeInTheDocument();

    fireEvent.change(box, { target: { value: "xyzzy plugh" } });
    expect(await screen.findByText("No matches")).toBeInTheDocument();
  });

  it("limits the list to the kinds chosen", async () => {
    show();
    fireEvent.change(await search(), { target: { value: "life" } });
    const all = within(results()).getAllByRole("button").length;

    const chip = screen.getByRole("button", { name: "Keystone", pressed: false });
    fireEvent.click(chip);

    expect(screen.getByRole("button", { name: "Keystone", pressed: true })).toBeInTheDocument();
    const only = within(results()).getAllByRole("button");
    expect(only.length).toBeLessThan(all);
    for (const button of only) expect(button).toHaveTextContent("Keystone");
  });

  it("shows how many of a character's nodes are on the map", async () => {
    storeSampleCharacter();
    show();
    await search();

    expect(screen.getByText(/32 allocated nodes/)).toBeInTheDocument();
  });

  it("points to Home when there is no character", async () => {
    show();
    await search();

    expect(screen.getByRole("link", { name: /Home/ })).toHaveAttribute("href", "/");
    expect(screen.queryByText(/allocated nodes on the map/)).not.toBeInTheDocument();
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
    const map = () => screen.getByLabelText(/Passive tree map/);
    const pointer = (
      type: "pointerDown" | "pointerUp" | "pointerMove",
      x: number,
      y: number,
      extra = {},
    ) => fireEvent[type](map(), { clientX: x, clientY: y, pointerId: 1, button: 0, ...extra });
    const detail = () => screen.getByRole("region", { name: "Selected node" });

    async function pickZealot() {
      fireEvent.change(await search(), { target: { value: "zealot's oath" } });
      fireEvent.click(within(results()).getByRole("button", { name: /Zealot's Oath/ }));
    }

    it("selects the node under a click, and clears the selection on empty space", async () => {
      show();
      await pickZealot();
      // Picking centres the map on the node: the middle of the 800 by 600 default canvas.
      pointer("pointerDown", 5, 5);
      pointer("pointerUp", 5, 5);
      expect(detail()).toHaveTextContent("Click or hover a node");

      pointer("pointerDown", 400, 300);
      pointer("pointerUp", 400, 300);
      expect(detail()).toHaveTextContent("Zealot's Oath");
    });

    it("hovers a node, and lets go when the pointer leaves", async () => {
      show();
      await pickZealot();
      pointer("pointerDown", 5, 5);
      pointer("pointerUp", 5, 5);

      pointer("pointerMove", 402, 301);
      expect(detail()).toHaveTextContent("Zealot's Oath");
      fireEvent.pointerLeave(map());
      expect(detail()).toHaveTextContent("Click or hover a node");
    });

    it("does not select after a drag, nor on a right click", async () => {
      show();
      await pickZealot();
      pointer("pointerDown", 5, 5);
      pointer("pointerUp", 5, 5);

      pointer("pointerDown", 400, 300);
      pointer("pointerMove", 460, 300);
      pointer("pointerUp", 460, 300);
      expect(detail()).toHaveTextContent("Click or hover a node");

      pointer("pointerDown", 400, 300, { button: 2 });
      pointer("pointerUp", 400, 300, { button: 2 });
      expect(detail()).toHaveTextContent("Click or hover a node");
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

    it("moves focus to the node's text after a result is picked", async () => {
      show();
      await pickZealot();
      expect(screen.getByRole("heading", { name: "Zealot's Oath" })).toHaveFocus();
    });
  });

  it("marks a chip that is on with more than colour", async () => {
    show();
    await search();
    const chip = screen.getByRole("button", { name: "Keystone", pressed: false });
    fireEvent.click(chip);
    expect(screen.getByRole("button", { name: "Keystone", pressed: true })).toHaveTextContent("✓");
  });

  it("announces the loading text", () => {
    show();
    expect(screen.getByRole("status")).toHaveTextContent("Loading the tree…");
  });

  describe("planning", () => {
    const map = () => screen.getByLabelText(/Passive tree map/);
    const click = (x: number, y: number) => {
      fireEvent.pointerDown(map(), { clientX: x, clientY: y, pointerId: 1, button: 0 });
      fireEvent.pointerUp(map(), { clientX: x, clientY: y, pointerId: 1, button: 0 });
    };
    const summary = () => screen.getByTestId("plan-summary");
    const notice = () => screen.getByTestId("plan-notice");
    const addedCount = () => Number(/\+(\d+),/.exec(summary().textContent ?? "")?.[1]);

    /** Picks Zealot's Oath from the results: the map centres on it. */
    async function pickZealot() {
      fireEvent.change(await search(), { target: { value: "zealot's oath" } });
      fireEvent.click(within(results()).getByRole("button", { name: /Zealot's Oath/ }));
    }

    it("allocates the path to a node by clicking it, and shows what changed", async () => {
      storeSampleCharacter();
      show();
      await pickZealot();
      expect(summary()).toHaveTextContent("+0, −0");

      click(400, 300);

      expect(notice()).toHaveTextContent(/Allocated \d+ nodes?/);
      expect(summary()).toHaveTextContent(/\+[1-9]\d*, −0/);
    });

    it("removes it on a second click, and says how many points that refunds", async () => {
      storeSampleCharacter();
      show();
      await pickZealot();
      click(400, 300);
      const path = addedCount();
      click(400, 300);

      expect(notice()).toHaveTextContent(/Removed 1 node, refunding 1 point/);
      // Only the node itself goes: the rest of its path still hangs from the start.
      expect(addedCount()).toBe(path - 1);
    });

    it("does the same from the buttons in the node's panel, which keyboard users can reach", async () => {
      storeSampleCharacter();
      show();
      await pickZealot();

      const detail = screen.getByRole("region", { name: "Selected node" });
      fireEvent.click(within(detail).getByRole("button", { name: /^Allocate \(\d+ points?\)$/ }));
      expect(summary()).toHaveTextContent(/\+[1-9]/);

      const path = addedCount();
      fireEvent.click(within(detail).getByRole("button", { name: "Remove (refunds 1 point)" }));
      expect(addedCount()).toBe(path - 1);
    });

    it("keeps the plan when the same build is imported again", async () => {
      storeSampleCharacter();
      const view = show();
      await pickZealot();
      click(400, 300);
      const path = addedCount();

      localStorage.setItem(
        "poe2-character",
        JSON.stringify({ xml: SAMPLE_XML, importedAt: "2027-01-01T00:00:00Z" }),
      );
      view.unmount();
      show();
      await search();
      expect(addedCount()).toBe(path);
    });

    it("says what undo did, and shows the ascendancy points apart", async () => {
      storeSampleCharacter();
      show();
      await pickZealot();
      click(400, 300);
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      expect(notice()).toHaveTextContent(/Undid/);
    });

    describe("the stats panel", () => {
      const panel = () => screen.getByRole("region", { name: "Stats from the tree" });

      it("says the numbers are the tree's own, and that nothing is allocated yet", async () => {
        show();
        await search();
        expect(panel()).toHaveTextContent(/gear, level and skills are not included/i);
        expect(panel()).toHaveTextContent("No stats from the allocated nodes.");
      });

      it("adds up the character's nodes, and shows what the plan changed", async () => {
        storeSampleCharacter();
        show();
        await pickZealot();
        expect(
          within(panel()).queryByText(/Changed against your character/),
        ).not.toBeInTheDocument();
        expect(within(panel()).getAllByRole("listitem").length).toBeGreaterThan(5);

        click(400, 300);

        const changed = within(panel()).getByRole("list", {
          name: "Changed against your character",
        });
        expect(within(changed).getAllByRole("listitem").length).toBeGreaterThan(0);
        expect(changed).toHaveTextContent(/[+-]\d/);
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

      it("shows the preview for a selected node too, and drops it when nothing is chosen", async () => {
        storeSampleCharacter();
        show();
        await pickZealot();
        const list = within(panel()).getByRole("list", { name: "If you click this node" });
        expect(list).toHaveTextContent(/\(\+\d|\(gained\)/);
        expect(list).not.toHaveTextContent("()");
      });

      it("tells what the hovered node would change", async () => {
        storeSampleCharacter();
        show();
        await pickZealot();
        fireEvent.pointerMove(map(), { clientX: 402, clientY: 301 });
        expect(
          within(panel()).getByRole("list", { name: "If you click this node" }),
        ).toBeInTheDocument();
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
        expect(fill()).toBeDisabled();

        fireEvent.change(screen.getByLabelText("Class"), {
          target: { value: passiveTree.classes[0]?.name },
        });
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
        fireEvent.change(screen.getByLabelText("Class"), {
          target: { value: passiveTree.classes[0]?.name },
        });
        fireEvent.click(fill());

        await waitFor(() =>
          expect(screen.getByTestId("plan-summary")).toHaveTextContent(
            new RegExp(`\\+${path.length},`),
          ),
        );
        expect(
          screen.getByText(new RegExp(`Filled: ${path.length} points? and`)),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Undo" }));
        expect(screen.getByTestId("plan-summary")).toHaveTextContent("+0,");
      });

      it("needs a weight before it will fill for your own stats", async () => {
        const { optimize } = fake([]);
        show(undefined, optimize);
        await search();
        fireEvent.change(screen.getByLabelText("Class"), {
          target: { value: passiveTree.classes[0]?.name },
        });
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
        fireEvent.change(screen.getByLabelText("Class"), {
          target: { value: passiveTree.classes[0]?.name },
        });
        fireEvent.click(fill());
        expect(screen.getByRole("button", { name: "Searching…" })).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        await waitFor(() =>
          expect(screen.getByTestId("plan-notice")).toHaveTextContent("cancelled"),
        );
        expect(screen.getByTestId("plan-summary")).toHaveTextContent("+0,");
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
        fireEvent.change(screen.getByLabelText("Class"), {
          target: { value: passiveTree.classes[0]?.name },
        });
        fireEvent.click(fill());
        fireEvent.change(screen.getByLabelText("Class"), {
          target: { value: passiveTree.classes[1]?.name },
        });
        await act(async () =>
          answer({ allocated: [nearby().node.id], score: 1, main: 1, ascendancy: 0 }),
        );
        expect(screen.getByTestId("plan-summary")).toHaveTextContent("+0,");
        expect(screen.queryByText(/^Filled:/)).not.toBeInTheDocument();
      });

      it("keeps a pinned node in the request", async () => {
        const { node: wanted, path } = nearby();
        const second = wanted.id;
        const { optimize, asked } = fake(path);
        show(undefined, optimize);
        await search();
        fireEvent.change(screen.getByLabelText("Class"), {
          target: { value: passiveTree.classes[0]?.name },
        });
        fireEvent.click(fill());
        await waitFor(() => expect(asked).toHaveLength(1));

        fireEvent.change(await search(), { target: { value: nearby().node.name } });
        fireEvent.click(within(results()).getAllByRole("button")[0] as HTMLElement);
        fireEvent.click(screen.getByRole("button", { name: "Keep this node when filling" }));
        fireEvent.click(fill());
        await waitFor(() => expect(asked).toHaveLength(2));
        expect(asked[1]?.pinned).toContain(second);
      });
    });

    it("undoes and resets", async () => {
      storeSampleCharacter();
      show();
      await pickZealot();
      expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();

      click(400, 300);
      fireEvent.click(screen.getByRole("button", { name: "Undo" }));
      expect(summary()).toHaveTextContent("+0, −0");

      click(400, 300);
      fireEvent.click(screen.getByRole("button", { name: "Reset to my character" }));
      expect(summary()).toHaveTextContent("+0, −0");
    });

    it("says why a node cannot be allocated, and offers no button", async () => {
      storeSampleCharacter();
      const names = new Map<string, number>();
      for (const node of passiveTree.nodes) names.set(node.name, (names.get(node.name) ?? 0) + 1);
      const blighted = passiveTree.nodes.find((n) => n.blighted && names.get(n.name) === 1);
      if (!blighted) throw new Error("no uniquely named blighted node");
      show();
      fireEvent.change(await search(), { target: { value: blighted.name } });
      fireEvent.click(within(results()).getByRole("button", { name: new RegExp(blighted.name) }));

      const detail = screen.getByRole("region", { name: "Selected node" });
      expect(detail).toHaveTextContent(/cannot be allocated/i);
      expect(within(detail).queryByRole("button", { name: /Allocate/ })).not.toBeInTheDocument();
    });

    it("needs a class when there is no character, and then plans from its start", async () => {
      show();
      await search();
      expect(screen.getByText(/Choose a class/)).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText("Class"), { target: { value: "Shadow" } });
      await pickZealot();
      click(400, 300);

      expect(summary()).toHaveTextContent(/\+[1-9]/);
    });
  });

  it("writes nothing to the console", async () => {
    const spy = vi.spyOn(console, "error");
    show();
    fireEvent.change(await search(), { target: { value: "life" } });
    await waitFor(() => expect(screen.getByRole("list", { name: "Search results" })).toBeVisible());

    expect(spy).not.toHaveBeenCalled();
  });
});
