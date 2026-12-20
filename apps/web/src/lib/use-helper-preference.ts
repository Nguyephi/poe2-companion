import { useSyncExternalStore } from "react";

const KEY = "poe2-helper-enabled";
const listeners = new Set<() => void>();

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false; // Storage can be blocked; the helper then stays off.
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  // Keeps other tabs in step.
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function write(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, so the choice cannot be kept and the helper stays off.
  }
  listeners.forEach((listener) => listener());
}

/**
 * Whether this browser should connect to the desktop helper. Off until the user turns it on, so
 * the site never contacts the user's computer unasked.
 */
export function useHelperPreference(): [boolean, (on: boolean) => void] {
  const enabled = useSyncExternalStore(subscribe, read, () => false);
  return [enabled, write];
}
