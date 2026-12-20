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
