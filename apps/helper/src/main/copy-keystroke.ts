/** Sending the one keystroke to the game. The keyboard is passed in, so this can be tested. */

interface Keyboard {
  keyToggle(key: number, toggle: "up"): void;
  keyTap(key: number, modifiers: number[]): void;
}

type Keys = Record<"C" | "Ctrl" | "Alt" | "Shift" | "ShiftRight", number>;

/**
 * Sends a single Ctrl+Alt+C. Shift is released first: the player may still be holding it from a
 * hotkey that uses it, and the game does not copy on Ctrl+Alt+Shift+C.
 */
export function sendCopyKeystroke(keyboard: Keyboard, keys: Keys): void {
  keyboard.keyToggle(keys.Shift, "up");
  keyboard.keyToggle(keys.ShiftRight, "up");
  keyboard.keyTap(keys.C, [keys.Ctrl, keys.Alt]);
}
