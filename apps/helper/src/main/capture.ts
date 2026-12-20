/**
 * Item capture. One hotkey press sends at most one copy keystroke to the game, never more.
 * Everything that touches the system is passed in, so this can be tested with mocks.
 */
import { parseItem, type ParsedItem } from "@poe2/items";

export interface CaptureDeps {
  isGameFocused(): Promise<boolean>;
  readText(): Promise<string>;
  /** Saves the clipboard and returns a function that puts it back, or null if it cannot be saved. */
  snapshot(): Promise<(() => Promise<void>) | null>;
  /** Sends a single Ctrl+Alt+C. */
  sendCopy(): void;
  sleep(ms: number): Promise<void>;
  now(): number;
  onItem(text: string, item: ParsedItem): void;
}

export type CaptureResult =
  | "captured"
  | "no-item"
  | "not-focused"
  | "ignored"
  /** The clipboard holds something that could not be saved, so nothing was sent. */
  | "clipboard-unsafe";

/**
 * A held hotkey auto-repeats: Windows waits up to 1 s, then repeats at least every 400 ms.
 * Presses closer together than this are treated as the same press.
 */
export const QUIET_MS = 1100;
const COPY_TIMEOUT_MS = 500;
const POLL_MS = 20;

export function createCapture(deps: CaptureDeps): () => Promise<CaptureResult> {
  let busy = false;
  let lastPress = Number.NEGATIVE_INFINITY;

  async function run(): Promise<CaptureResult> {
    if (!(await deps.isGameFocused())) return "not-focused";

    const restore = await deps.snapshot();
    if (!restore) return "clipboard-unsafe";
    const before = await deps.readText();
    // Saving the clipboard takes a moment, and the player may have switched windows meanwhile.
    if (!(await deps.isGameFocused())) return "not-focused";

    let copied: string | null = null;
    try {
      deps.sendCopy();

      const deadline = deps.now() + COPY_TIMEOUT_MS;
      let text = await deps.readText();
      while ((text === before || text === "") && deps.now() < deadline) {
        await deps.sleep(POLL_MS);
        text = await deps.readText();
      }
      // Nothing was copied, so the clipboard is left alone.
      if (text === before || text === "") return "no-item";
      copied = text;

      const item = parseItem(text);
      if (!item.itemClass) return "no-item";
      deps.onItem(text, item);
      return "captured";
    } finally {
      // Put the user's clipboard back, even after an error, but only over what the game copied:
      // if the user copied something else in the meantime, that stays.
      const current = await deps.readText();
      const changed = current !== before && current !== "";
      if (changed && (copied === null || current === copied)) await restore();
    }
  }

  return async () => {
    const now = deps.now();
    const repeated = now - lastPress < QUIET_MS;
    lastPress = now;
    if (busy || repeated) return "ignored";

    busy = true;
    try {
      return await run();
    } finally {
      busy = false;
    }
  };
}
