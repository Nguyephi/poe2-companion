import { useEffect, useEffectEvent, useState } from "react";

const DEFAULT_PORT = 47321;
/** Wait before the first retry; it doubles after each failure, up to the maximum. */
const RETRY_MS = 3000;
const MAX_RETRY_MS = 30_000;

const PORT_KEY = "poe2-helper-port";

const validPort = (value: string | null) => {
  const port = Number(value);
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : null;
};

/**
 * The helper's port can be changed; open `/loot?helperPort=5005` to match. It is remembered for
 * this browser tab, because the header links do not carry the query string.
 */
function helperPort(): number {
  const asked = validPort(new URLSearchParams(window.location.search).get("helperPort"));
  try {
    if (asked) sessionStorage.setItem(PORT_KEY, String(asked));
    return asked ?? validPort(sessionStorage.getItem(PORT_KEY)) ?? DEFAULT_PORT;
  } catch {
    return asked ?? DEFAULT_PORT; // Storage can be blocked.
  }
}

function itemText(data: unknown): string | null {
  try {
    const message = JSON.parse(String(data)) as { type?: unknown; text?: unknown } | null;
    return message?.type === "item" && typeof message.text === "string" ? message.text : null;
  } catch {
    return null;
  }
}

export interface HelperBuild {
  name: string;
  savedAt: string;
  xml: string;
}

function buildOf(data: unknown): HelperBuild | null {
  try {
    const message = JSON.parse(String(data)) as Record<string, unknown> | null;
    if (message?.type !== "build") return null;
    const { name, savedAt, xml } = message;
    if (typeof name !== "string" || typeof savedAt !== "string" || typeof xml !== "string")
      return null;
    return Number.isNaN(Date.parse(savedAt)) ? null : { name, savedAt, xml };
  } catch {
    return null;
  }
}

/**
 * Calls `onItem` for each item the desktop helper captures, and reports whether it is reachable.
 * The items come over a WebSocket to this computer (127.0.0.1 only), opened when the page loads
 * and retried quietly with growing gaps until the helper answers.
 */
export function useHelperFeed(
  onItem: (text: string) => void,
  onBuild: (build: HelperBuild) => void = () => undefined,
): boolean {
  const [connected, setConnected] = useState(false);
  const receive = useEffectEvent(onItem);
  const receiveBuild = useEffectEvent(onBuild);

  useEffect(() => {
    let socket: WebSocket;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let wait = RETRY_MS;
    let stopped = false;

    function connect() {
      socket = new WebSocket(`ws://127.0.0.1:${helperPort()}`);
      socket.onopen = () => {
        wait = RETRY_MS;
        setConnected(true);
      };
      socket.onmessage = (event) => {
        const text = itemText(event.data);
        if (text !== null) return receive(text);
        const build = buildOf(event.data);
        if (build) receiveBuild(build);
      };
      socket.onclose = () => {
        if (stopped) return;
        setConnected(false);
        retry = setTimeout(connect, wait);
        wait = Math.min(wait * 2, MAX_RETRY_MS);
      };
    }
    connect();

    return () => {
      stopped = true;
      clearTimeout(retry);
      socket.close();
      setConnected(false);
    };
  }, []);

  return connected;
}
