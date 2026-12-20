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

const latest = () => within(screen.getByRole("region", { name: "Latest capture" }));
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
  it("connects to the helper on this computer and shows the status", () => {
    render(<ItemPage />);

    expect(socket().url).toBe("ws://127.0.0.1:47321");
    expect(screen.getByRole("status")).toHaveTextContent("Helper not running");
    open();
    expect(screen.getByRole("status")).toHaveTextContent("Helper connected");
  });

  it("uses the port given in the address", () => {
    window.history.replaceState(null, "", "/item?helperPort=5005");
    render(<ItemPage />);

    expect(socket().url).toBe("ws://127.0.0.1:5005");
  });

  it("shows each new item at the top and keeps the last 10", () => {
    render(<ItemPage />);
    open();

    for (let i = 1; i <= 12; i++) capture(`Item ${i}`);

    expect(latest().getByRole("heading", { level: 2 })).toHaveTextContent("Item 12");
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
    expect(latest().getByRole("heading", { level: 2 })).toHaveTextContent("First");

    capture("Third");
    expect(latest().getByRole("heading", { level: 2 })).toHaveTextContent("Third");
  });

  it("ignores messages that are not items", () => {
    render(<ItemPage />);
    open();

    for (const data of ["nonsense", "null", '{"type":"other"}', '{"type":"item","text":5}']) {
      receive(data);
    }
    receive(JSON.stringify({ type: "item", text: "not an item" }));

    expect(screen.queryByRole("region", { name: "Latest capture" })).not.toBeInTheDocument();
  });

  it("retries every few seconds until the helper is back", () => {
    render(<ItemPage />);
    open();
    capture("Kept");

    drop();
    expect(screen.getByRole("status")).toHaveTextContent("Helper not running");
    expect(FakeSocket.instances).toHaveLength(1);

    act(() => vi.advanceTimersByTime(3000));
    expect(FakeSocket.instances).toHaveLength(2);
    drop();
    act(() => vi.advanceTimersByTime(3000));
    expect(FakeSocket.instances).toHaveLength(3);

    open();
    expect(screen.getByRole("status")).toHaveTextContent("Helper connected");
    expect(recent()).toEqual(["Kept"]);
  });

  it("closes the connection and stops retrying when the page is left", () => {
    const { unmount } = render(<ItemPage />);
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
    open();

    capture("Quiet");
    expect(document.title).toBe("Item parser");

    fireEvent.click(screen.getByRole("checkbox", { name: "Alert me on new items" }));
    capture("Loud");
    expect(document.title).toBe("New item: Loud");

    act(() => vi.advanceTimersByTime(10_000));
    expect(document.title).toBe("Item parser");
  });

  it("keeps the paste box working", () => {
    render(<ItemPage />);

    fireEvent.change(screen.getByLabelText("Item text"), {
      target: { value: "Item Class: Rings\nRarity: Rare\nPasted\nIron Ring" },
    });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Pasted");
  });
});
