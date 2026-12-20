import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ItemPage from "./page";

class FakeSocket {
  static instances: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  closed = false;
  constructor(readonly url: string) {
    FakeSocket.instances.push(this);
  }
  close() {
    this.closed = true;
  }
}

const socket = () => FakeSocket.instances[FakeSocket.instances.length - 1]!;
const open = () => act(() => socket().onopen?.());
const drop = () => act(() => socket().onclose?.());
const receive = (data: string) => act(() => socket().onmessage?.({ data }));
const capture = (name: string) =>
  receive(
    JSON.stringify({ type: "item", text: `Item Class: Rings\nRarity: Rare\n${name}\nIron Ring` }),
  );

const enable = () =>
  fireEvent.click(screen.getByRole("checkbox", { name: "Connect to the desktop helper" }));

const shownName = () => screen.getByRole("heading", { level: 2 });
const pasteBox = () => screen.getByLabelText<HTMLTextAreaElement>("Item text");
const recent = () =>
  within(screen.getByRole("region", { name: "Recent items" }))
    .getAllByRole("button")
    .map((button) => button.textContent);

beforeEach(() => {
  localStorage.clear();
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
  it("connects to the helper on this computer and shows the status", () => {
    render(<ItemPage />);
    enable();

    expect(socket().url).toBe("ws://127.0.0.1:47321");
    expect(screen.getByRole("status")).toHaveTextContent("Helper not running");
    open();
    expect(screen.getByRole("status")).toHaveTextContent("Helper connected");
  });

  it("uses the port given in the address", () => {
    window.history.replaceState(null, "", "/item?helperPort=5005");
    render(<ItemPage />);
    enable();

    expect(socket().url).toBe("ws://127.0.0.1:5005");
  });

  it("shows each new item at the top and keeps the last 10", () => {
    render(<ItemPage />);
    enable();
    open();

    for (let i = 1; i <= 12; i++) capture(`Item ${i}`);

    expect(shownName()).toHaveTextContent("Item 12");
    expect(recent()).toHaveLength(10);
    expect(recent()[0]).toBe("Item 12");
    expect(recent()[9]).toBe("Item 3");
  });

  it("puts a captured item in the paste box, shown once, without moving focus", () => {
    render(<ItemPage />);
    enable();
    open();
    const focused = document.activeElement;

    capture("Captured");

    expect(pasteBox().value).toContain("Captured");
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(document.activeElement).toBe(focused);
  });

  it("can reopen an earlier item, and jumps back when a new one arrives", () => {
    render(<ItemPage />);
    enable();
    open();
    capture("First");
    capture("Second");

    fireEvent.click(screen.getByRole("button", { name: "First" }));
    expect(shownName()).toHaveTextContent("First");
    expect(pasteBox().value).toContain("First");

    capture("Third");
    expect(shownName()).toHaveTextContent("Third");
  });

  it("ignores messages that are not items", () => {
    render(<ItemPage />);
    enable();
    open();

    for (const data of ["nonsense", "null", '{"type":"other"}', '{"type":"item","text":5}']) {
      receive(data);
    }
    receive(JSON.stringify({ type: "item", text: "not an item" }));

    expect(pasteBox().value).toBe("");
    expect(screen.queryByRole("region", { name: "Recent items" })).not.toBeInTheDocument();
  });

  it("retries with growing gaps until the helper is back", () => {
    render(<ItemPage />);
    enable();
    open();
    capture("Kept");

    drop();
    expect(screen.getByRole("status")).toHaveTextContent("Helper not running");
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
    expect(screen.getByRole("status")).toHaveTextContent("Helper connected");
    expect(recent()).toEqual(["Kept"]);

    // A fresh drop starts again from the shortest gap.
    drop();
    act(() => vi.advanceTimersByTime(3000));
    expect(FakeSocket.instances).toHaveLength(8);
  });

  it("does not contact this computer until the helper is turned on", () => {
    render(<ItemPage />);

    expect(FakeSocket.instances).toHaveLength(0);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("remembers that the helper was turned on", () => {
    const { unmount } = render(<ItemPage />);
    enable();
    unmount();

    render(<ItemPage />);

    expect(FakeSocket.instances).toHaveLength(2);
    expect(screen.getByRole("checkbox", { name: "Connect to the desktop helper" })).toBeChecked();
  });

  it("closes the connection and stops retrying when turned off", () => {
    render(<ItemPage />);
    enable();
    open();
    const first = socket();

    enable(); // clicking again turns it off
    first.onclose?.();
    act(() => vi.advanceTimersByTime(60_000));

    expect(first.closed).toBe(true);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("closes the connection and stops retrying when the page is left", () => {
    const { unmount } = render(<ItemPage />);
    enable();
    const first = socket();

    unmount();
    first.onclose?.();
    act(() => vi.advanceTimersByTime(10_000));

    expect(first.closed).toBe(true);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("flashes the title only when alerts are turned on", () => {
    document.title = "Item parser";
    render(<ItemPage />);
    enable();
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

  it("keeps the paste box working", () => {
    render(<ItemPage />);

    fireEvent.change(screen.getByLabelText("Item text"), {
      target: { value: "Item Class: Rings\nRarity: Rare\nPasted\nIron Ring" },
    });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Pasted");
  });
});
