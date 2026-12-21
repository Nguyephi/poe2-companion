import { win32 } from "node:path";

export interface Settings {
  /** Electron accelerator that captures the hovered item. */
  hotkey: string;
  /** Address of the companion web app. */
  appUrl: string;
  /** Local port the web app connects to for captured items. */
  port: number;
  /** PoB2's builds folder, read-only. Empty means find it automatically. */
  pobFolder: string;
}

export const DEFAULT_SETTINGS: Settings = {
  hotkey: "F8",
  appUrl: "http://localhost:3000",
  port: 47321,
  pobFolder: "",
};

/** Saved with the settings, so that files from before it can be told apart and migrated. */
const VERSION = 4;
/** The default of each older settings version; a file still holding it moves to the new default. */
const OLD_DEFAULT_HOTKEY_BY_VERSION = new Map<number, string>([
  [1, "Alt+D"], // files without a version count as 1
  [2, "Ctrl+D"],
]);

export const serializeSettings = (settings: Settings) =>
  JSON.stringify({ version: VERSION, ...settings }, null, 2);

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

const MAX_PATH = 260;

/**
 * An absolute Windows folder path on a drive letter (C:\ or C:/), below the drive's root. It is
 * only ever read from, never run, and need not exist.
 *
 * Not accepted: network shares (\\server\share), since Windows would connect to the server over
 * SMB and send the user's credentials; and drive roots such as C:\, since the helper watches the
 * folder and all its subfolders.
 */
export function isWindowsFolderPath(path: string): boolean {
  if (path.length > MAX_PATH) return false;
  // Control characters, and characters Windows does not allow in names (this also rules out \\?\).
  if (/[\u0000-\u001f\u007f<>"|?*]/.test(path)) return false;
  if (!/^[a-zA-Z]:[\\/]/.test(path)) return false;
  // C:\, C:/, C:\\, C:\Users\.. and C:/. all come down to the root.
  return !/^[a-zA-Z]:\\$/.test(win32.normalize(path));
}

/** Returns a message for the user, or null if the settings are fine. */
export function validateSettings({ hotkey, appUrl, port, pobFolder }: Settings): string | null {
  const normalised = normaliseHotkey(hotkey);
  if (!normalised)
    return "Use a modifier plus a letter or number (such as Ctrl+Shift+F), or an F key.";
  // Ctrl+Alt+C is what the helper sends to the game, so it would trigger itself. Shift is released
  // before sending, so Ctrl+Alt+Shift+C would too.
  if (normalised === "alt+ctrl+c" || normalised === "alt+ctrl+shift+c") {
    return "Ctrl+Alt+C is reserved for copying the item.";
  }
  if (!appOrigin(appUrl)) return "Use an https address, or http on localhost.";
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    return "Use a port between 1024 and 65535.";
  }
  if (pobFolder !== "" && !isWindowsFolderPath(pobFolder)) {
    return "Leave the PoB2 folder empty, or use a full path on a local drive such as C:\\Users\\you\\Documents\\Path of Building (PoE2)\\Builds. Network shares and whole drives are not allowed.";
  }
  return null;
}

/** Reads a saved settings file, keeping each value only if it is valid. */
export function readSettings(json: string | null): Settings {
  let saved: Partial<Record<keyof Settings | "version", unknown>> = {};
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
  keep("pobFolder"); // files before version 4 have none, so they read as "" (automatic)
  const version = typeof saved.version === "number" ? saved.version : 1;
  if (version < VERSION && saved.hotkey === OLD_DEFAULT_HOTKEY_BY_VERSION.get(version)) {
    result.hotkey = DEFAULT_SETTINGS.hotkey;
  }
  return result;
}

/** For an Origin header: it must be exactly the companion app's origin. */
export const isAllowedOrigin = (origin: string | undefined, appUrl: string) =>
  origin !== undefined && origin === appOrigin(appUrl);
