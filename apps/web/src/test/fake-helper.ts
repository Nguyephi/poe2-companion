import { act } from "@testing-library/react";

/** Stands in for the browser's WebSocket so tests can play the desktop helper. */
export class FakeSocket {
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

export const socket = () => FakeSocket.instances[FakeSocket.instances.length - 1]!;
export const open = () => act(() => socket().onopen?.());
export const drop = () => act(() => socket().onclose?.());
export const receive = (data: string) => act(() => socket().onmessage?.({ data }));
/** The helper sends an item it captured. */
export const sendItem = (text: string) => receive(JSON.stringify({ type: "item", text }));
