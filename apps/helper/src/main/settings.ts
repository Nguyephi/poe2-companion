export interface Settings {
  /** Electron accelerator that captures the hovered item. */
  hotkey: string;
  /** Address of the companion web app. */
  appUrl: string;
  /** Local port the web app connects to for captured items. */
  port: number;
  /** Also show items in an always-on-top window. */
  showOverlay: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  hotkey: "Alt+D",
  appUrl: "http://localhost:3000",
  port: 47321,
  showOverlay: false,
};
export const OVERLAY_HOTKEY = "Alt+Shift+D";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const MODIFIERS: Record<string, string> = {
  ctrl: "ctrl",
  control: "ctrl",
  commandorcontrol: "ctrl",
  alt: "alt",
  shift: "shift",
  super: "super",
};

/** A comparable form of a hotkey, or null if it is not one we accept. */
function normaliseHotkey(hotkey: string): string | null {
  const parts = hotkey.toLowerCase().split("+");
  const key = parts.pop() ?? "";
  const modifiers = parts.map((part) => MODIFIERS[part]);
  const isFunctionKey = /^f([1-9]|1\d|2[0-4])$/.test(key);
  if (!isFunctionKey && !/^[a-z0-9]$/.test(key)) return null;
  if (modifiers.some((m) => m === undefined)) return null;
  // A bare letter or digit would be swallowed everywhere, including in game chat.
  if (modifiers.length === 0 && !isFunctionKey) return null;
  return [...modifiers.sort(), key].join("+");
}

function appOrigin(appUrl: string): string | null {
  try {
    const url = new URL(appUrl);
    if (url.username || url.password) return null;
    if (url.protocol === "https:") return url.origin;
    return url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname) ? url.origin : null;
  } catch {
    return null;
  }
}

/** Returns a message for the user, or null if the settings are fine. */
export function validateSettings({ hotkey, appUrl, port }: Settings): string | null {
  const normalised = normaliseHotkey(hotkey);
  if (!normalised) return "Use a modifier plus a letter or number (such as Alt+D), or an F key.";
  // Ctrl+Alt+C is what the helper sends to the game, so it would trigger itself.
  if (normalised === "alt+ctrl+c") return "Ctrl+Alt+C is reserved for copying the item.";
  if (normalised === normaliseHotkey(OVERLAY_HOTKEY)) {
    return `${OVERLAY_HOTKEY} already shows and hides the overlay.`;
  }
  if (!appOrigin(appUrl)) return "Use an https address, or http on localhost.";
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return "Use a port between 1024 and 65535.";
  }
  return null;
}

/** Reads a saved settings file, keeping each value only if it is valid. */
export function readSettings(json: string | null): Settings {
  let saved: Partial<Record<keyof Settings, unknown>> = {};
  try {
    saved = (JSON.parse(json ?? "{}") as typeof saved | null) ?? {};
  } catch {
    // A broken file falls back to the defaults.
  }
  const result: Settings = { ...DEFAULT_SETTINGS };
  const keep = <K extends keyof Settings>(key: K) => {
    const value = saved[key];
    if (typeof value !== typeof DEFAULT_SETTINGS[key]) return;
    const candidate = { ...DEFAULT_SETTINGS, [key]: value as Settings[K] };
    if (!validateSettings(candidate)) result[key] = candidate[key];
  };
  keep("hotkey");
  keep("appUrl");
  keep("port");
  keep("showOverlay");
  return result;
}

/** For an Origin header: it must be exactly the companion app's origin. */
export const isAllowedOrigin = (origin: string | undefined, appUrl: string) =>
  origin !== undefined && origin === appOrigin(appUrl);

export function isAllowedUrl(url: string, appUrl: string): boolean {
  try {
    return new URL(url).origin === appOrigin(appUrl);
  } catch {
    return false;
  }
}
