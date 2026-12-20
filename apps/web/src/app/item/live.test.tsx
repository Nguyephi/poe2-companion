import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { drop, FakeSocket, open, receive, sendItem, socket } from "@/test/fake-helper";
import ItemPage from "./page";

const capture = (name: string) => sendItem(`Item Class: Rings\nRarity: Rare\n${name}\nIron Ring`);

const status = () => screen.getByRole("status");
const shownName = () => screen.getByRole("heading", { level: 2 });
const recent = () =>
  within(screen.getByRole("region", { name: "Recent items" }))
    .getAllByRole("button")
    .map((button) => button.textContent);

beforeEach(() => {
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("Item page live updates", () => {
  it("connects to the helper on this computer as soon as the page loads", () => {
    render(<ItemPage />);

    expect(FakeSocket.instances).toHaveLength(1);
    expect(socket().url).toBe("ws://127.0.0.1:47321");
  });

  it("shows whether the helper is running", () => {
    render(<ItemPage />);

    expect(status()).toHaveTextContent("Helper not running. Start it from the tray");
    open();
    expect(status()).toHaveTextContent("Helper connected");
  });

  it("uses the port given in the address", () => {
    window.history.replaceState(null, "", "/item?helperPort=5005");
    render(<ItemPage />);

    expect(socket().url).toBe("ws://127.0.0.1:5005");
  });

  it.each(["80", "99999", "5005.5", "5005@evil.example", "evil.example:5005", ""])(
    "only ever connects to 127.0.0.1, even for the port %j",
    (port) => {
      window.history.replaceState(null, "", `/item?helperPort=${encodeURIComponent(port)}`);
      render(<ItemPage />);

      expect(socket().url).toBe("ws://127.0.0.1:47321");
    },
  );

  it("replaces the shown item with each new capture, without moving focus", () => {
    render(<ItemPage />);
    open();
    const focused = document.activeElement;

    capture("First");
    capture("Second");

    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(shownName()).toHaveTextContent("Second");
    expect(document.activeElement).toBe(focused);
  });

  it("lists each new item at the top and keeps the last 10", () => {
    render(<ItemPage />);
    open();

    for (let i = 1; i <= 12; i++) capture(`Item ${i}`);

    expect(shownName()).toHaveTextContent("Item 12");
    expect(recent()).toHaveLength(10);
    expect(recent()[0]).toBe("Item 12");
    expect(recent()[9]).toBe("Item 3");
  });

  it("can reopen an earlier item, and jumps back when a new one arrives", () => {
    render(<ItemPage />);
    open();
    capture("First");
    capture("Second");

    fireEvent.click(screen.getByRole("button", { name: "First" }));
    expect(shownName()).toHaveTextContent("First");

    capture("Third");
    expect(shownName()).toHaveTextContent("Third");
  });

  it("ignores messages that are not items", () => {
    render(<ItemPage />);
    open();

    for (const data of ["nonsense", "null", '{"type":"other"}', '{"type":"item","text":5}']) {
      receive(data);
    }
    receive(JSON.stringify({ type: "item", text: "not an item" }));

    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Recent items" })).not.toBeInTheDocument();
  });

  it("retries quietly with growing gaps until the helper is back", () => {
    render(<ItemPage />);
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

  it("closes the connection and stops retrying when the page is left", () => {
    const { unmount } = render(<ItemPage />);
    const first = socket();

    unmount();
    first.onclose?.();
    act(() => vi.advanceTimersByTime(60_000));

    expect(first.closed).toBe(true);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("flashes the title only when alerts are turned on", () => {
    document.title = "Item parser";
    render(<ItemPage />);
    open();

    capture("Quiet");
    expect(document.title).toBe("Item parser");

    fireEvent.click(screen.getByRole("checkbox", { name: "Alert me on new items" }));
    capture("Loud");
    expect(document.title).toBe("New item: Loud");

    act(() => vi.advanceTimersByTime(10_000));
    expect(document.title).toBe("Item parser");
  });

  it("closes the alert sound when the page is left", () => {
    const close = vi.fn(async () => undefined);
    vi.stubGlobal(
      "AudioContext",
      class {
        close = close;
      },
    );
    const { unmount } = render(<ItemPage />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Alert me on new items" }));

    unmount();

    expect(close).toHaveBeenCalledTimes(1);
  });
});
