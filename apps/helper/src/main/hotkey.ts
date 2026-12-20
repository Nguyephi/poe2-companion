/** The part of Electron's `globalShortcut` the helper uses. */
export interface Shortcuts {
  unregisterAll(): void;
  register(accelerator: string, callback: () => void): boolean;
}

/**
 * Makes `hotkey` the helper's only global hotkey: every other one is released first.
 * Returns a message for the user if Windows refuses it.
 */
export function registerOnlyHotkey(
  shortcuts: Shortcuts,
  hotkey: string,
  capture: () => void,
): string | null {
  shortcuts.unregisterAll();
  if (shortcuts.register(hotkey, capture)) return null;
  return `${hotkey} is already used by Windows or another program. Choose another in Settings.`;
}

/**
 * Puts the previous hotkey back after a change failed. If Windows refuses that too, the helper has
 * no hotkey at all, so the user is told. Returns whether a hotkey is registered.
 */
export function restoreHotkey(
  shortcuts: Shortcuts,
  hotkey: string,
  capture: () => void,
  notify: (title: string, content: string) => void,
): boolean {
  if (!registerOnlyHotkey(shortcuts, hotkey, capture)) return true;
  notify(
    "No capture hotkey",
    `${hotkey} could not be registered again, so the helper has no capture hotkey. Choose another in Settings.`,
  );
  return false;
}
