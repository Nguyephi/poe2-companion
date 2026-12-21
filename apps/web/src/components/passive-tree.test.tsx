import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket } from "@/test/fake-helper";
import { storeSampleCharacter } from "@/test/pob";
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

const show = (loadTree?: () => Promise<never>) =>
  render(<PassiveTreeViewer {...(loadTree ? { loadTree } : {})} />, { wrapper: Providers });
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

  it("writes nothing to the console", async () => {
    const spy = vi.spyOn(console, "error");
    show();
    fireEvent.change(await search(), { target: { value: "life" } });
    await waitFor(() => expect(screen.getByRole("list", { name: "Search results" })).toBeVisible());

    expect(spy).not.toHaveBeenCalled();
  });
});
