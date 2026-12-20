import { useEffect, useEffectEvent, useState } from "react";

const DEFAULT_PORT = 47321;
const RETRY_MS = 3000;

/** The helper's port can be changed; open `/item?helperPort=5005` to match. */
function helperPort(): number {
  const port = Number(new URLSearchParams(window.location.search).get("helperPort"));
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : DEFAULT_PORT;
}

function itemText(data: unknown): string | null {
  try {
    const message = JSON.parse(String(data)) as { type?: unknown; text?: unknown } | null;
    return message?.type === "item" && typeof message.text === "string" ? message.text : null;
  } catch {
    return null;
  }
}

/**
 * Calls `onItem` for each item the desktop helper captures, and reports whether it is reachable.
 * In the helper's overlay the items come through its preload script; in a browser, over a
 * WebSocket to this computer, retried until the helper answers.
 */
export function useHelperFeed(onItem: (text: string) => void): boolean {
  const [connected, setConnected] = useState(false);
  const receive = useEffectEvent(onItem);

  useEffect(() => {
    if (window.poe2Helper) {
      const stop = window.poe2Helper.onItem((text) => receive(text));
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reports the external helper
      setConnected(true);
      return stop;
    }

    let socket: WebSocket;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;

    function connect() {
      socket = new WebSocket(`ws://127.0.0.1:${helperPort()}`);
      socket.onopen = () => setConnected(true);
      socket.onmessage = (event) => {
        const text = itemText(event.data);
        if (text !== null) receive(text);
      };
      socket.onclose = () => {
        if (stopped) return;
        setConnected(false);
        retry = setTimeout(connect, RETRY_MS);
      };
    }
    connect();

    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.close();
    };
  }, []);

  return connected;
}
