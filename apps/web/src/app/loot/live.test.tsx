import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HelperProvider } from "@/components/helper-provider";
import { drop, FakeSocket, open, receive, sendItem, socket } from "@/test/fake-helper";
import LootPage from "./page";

const capture = (name: string) => sendItem(`Item Class: Rings\nRarity: Rare\n${name}\nIron Ring`);

const status = () => screen.getByRole("status");
const shownName = () => screen.getByRole("heading", { level: 2 });
const recent = () =>
  within(screen.getByRole("region", { name: "Recent items" }))
    .getAllByRole("button")
    .map((button) => button.textContent);

beforeEach(() => {
  sessionStorage.clear();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("Loot identifier live updates", () => {
  it("connects to the helper on this computer as soon as the page loads", () => {
    render(<LootPage />, { wrapper: HelperProvider });

    expect(FakeSocket.instances).toHaveLength(1);
    expect(socket().url).toBe("ws://127.0.0.1:47321");
  });

  it("shows whether the helper is running", () => {
    render(<LootPage />, { wrapper: HelperProvider });

    expect(status()).toHaveTextContent("Helper not running. Start it from the tray");
    open();
    expect(status()).toHaveTextContent("Helper connected");
  });

  it("uses the port given in the address", () => {
    window.history.replaceState(null, "", "/loot?helperPort=5005");
    render(<LootPage />, { wrapper: HelperProvider });

    expect(socket().url).toBe("ws://127.0.0.1:5005");
  });

  it.each(["80", "99999", "5005.5", "5005@evil.example", "evil.example:5005", ""])(
    "only ever connects to 127.0.0.1, even for the port %j",
    (port) => {
      window.history.replaceState(null, "", `/loot?helperPort=${encodeURIComponent(port)}`);
      render(<LootPage />, { wrapper: HelperProvider });

      expect(socket().url).toBe("ws://127.0.0.1:47321");
    },
  );

  it("keeps the custom port after moving to a page address without it", () => {
    window.history.replaceState(null, "", "/loot?helperPort=5005");
    render(<LootPage />, { wrapper: HelperProvider }).unmount();

    window.history.replaceState(null, "", "/helper"); // as after a header link
    render(<LootPage />, { wrapper: HelperProvider });

    expect(socket().url).toBe("ws://127.0.0.1:5005");
  });

  it("replaces the shown item with each new capture, without moving focus", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();
    const focused = document.activeElement;

    capture("First");
    capture("Second");

    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(shownName()).toHaveTextContent("Second");
    expect(document.activeElement).toBe(focused);
  });

  it("lists each new item at the top and keeps the last 10", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();

    for (let i = 1; i <= 12; i++) capture(`Item ${i}`);

    expect(shownName()).toHaveTextContent("Item 12");
    expect(recent()).toHaveLength(10);
    expect(recent()[0]).toBe("Item 12");
    expect(recent()[9]).toBe("Item 3");
  });

  it("can reopen an earlier item, and jumps back when a new one arrives", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();
    capture("First");
    capture("Second");

    fireEvent.click(screen.getByRole("button", { name: "First" }));
    expect(shownName()).toHaveTextContent("First");

    capture("Third");
    expect(shownName()).toHaveTextContent("Third");
  });

  it("ignores messages that are not items", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();

    for (const data of ["nonsense", "null", '{"type":"other"}', '{"type":"item","text":5}']) {
      receive(data);
    }
    receive(JSON.stringify({ type: "item", text: "not an item" }));

    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Recent items" })).not.toBeInTheDocument();
  });

  it("retries quietly with growing gaps until the helper is back", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();
    capture("Kept");

    drop();
    expect(status()).toHaveTextContent("Helper not running");
    expect(shownName()).toHaveTextContent("Kept");
    for (const [wait, total] of [
      [3000, 2],
      [6000, 3],
      [12_000, 4],
      [24_000, 5],
      [30_000, 6],
      [30_000, 7],
    ] as const) {
      act(() => vi.advanceTimersByTime(wait - 1));
      expect(FakeSocket.instances).toHaveLength(total - 1);
      act(() => vi.advanceTimersByTime(1));
      expect(FakeSocket.instances).toHaveLength(total);
      if (total < 7) drop();
    }

    open();
    expect(status()).toHaveTextContent("Helper connected");
    expect(recent()).toEqual(["Kept"]);

    // A fresh drop starts again from the shortest gap.
    drop();
    act(() => vi.advanceTimersByTime(3000));
    expect(FakeSocket.instances).toHaveLength(8);
  });

  it("closes the connection and stops retrying when the app is left", () => {
    const { unmount } = render(<LootPage />, { wrapper: HelperProvider });
    const first = socket();

    unmount();
    first.onclose?.();
    act(() => vi.advanceTimersByTime(60_000));

    expect(first.closed).toBe(true);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("has no alert checkbox and makes no sound or title flash", () => {
    const sound = vi.fn();
    vi.stubGlobal("AudioContext", sound);
    document.title = "Item parser";
    render(<LootPage />, { wrapper: HelperProvider });
    open();

    capture("Quiet");

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(sound).not.toHaveBeenCalled();
    expect(document.title).toBe("Item parser");
  });

  it("moves a repeat capture to the top instead of adding a second row", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();
    capture("First");
    capture("Second");

    capture("First");

    expect(recent()).toEqual(["First", "Second"]);
    expect(shownName()).toHaveTextContent("First");
    expect(
      within(screen.getByRole("region", { name: "Recent items" })).getByRole("button", {
        name: "First",
      }),
    ).toHaveAttribute("aria-current", "true");
  });

  it("treats a copy with other line endings or trailing spaces as the same item", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();
    capture("Same");

    sendItem("Item Class: Rings  \r\nRarity: Rare\r\nSame\r\nIron Ring\r\n");

    expect(recent()).toEqual(["Same"]);
  });

  it("keeps items with different mods as separate rows", () => {
    render(<LootPage />, { wrapper: HelperProvider });
    open();

    sendItem("Item Class: Rings\nRarity: Rare\nTwin\nIron Ring\n--------\n+10 to Strength");
    sendItem("Item Class: Rings\nRarity: Rare\nTwin\nIron Ring\n--------\n+11 to Strength");

    expect(recent()).toEqual(["Twin", "Twin"]);
  });
});
