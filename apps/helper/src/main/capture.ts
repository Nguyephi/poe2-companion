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
  /** Puts plain text on the clipboard. */
  writeText(text: string): Promise<void>;
  /** Sends a single Ctrl+Alt+C. */
  sendCopy(): void;
  sleep(ms: number): Promise<void>;
  now(): number;
  /** Passes the item on and returns how many browser tabs received it. */
  onItem(text: string, item: ParsedItem): number;
  /** Records a step of the capture, for troubleshooting. */
  log(step: string): void;
}

export type CaptureResult =
  | "captured"
  | "no-item"
  | "not-focused"
  | "ignored"
  /** Pressed during a capture: it runs as soon as that capture ends. */
  | "queued"
  /** The clipboard holds something that could not be saved, so nothing was sent. */
  | "clipboard-unsafe";

/**
 * Electron registers the hotkey without Windows' no-repeat flag, so a held key fires again and
 * again: first after the repeat delay (250 to 1000 ms, 500 ms by default), then about 30 times a
 * second by default. Events closer together than this count as one held key, and each one extends
 * the window. Deliberate presses further apart always count.
 *
 * Known gap: the first repeat after a delay longer than this looks like a deliberate press, so
 * timing alone cannot stop a held key firing a second time.
 */
export const REPEAT_GAP_MS = 280;
/**
 * How long to wait for the game's copy. Generous, because a copy that lands after we stop watching
 * would stay on the user's clipboard.
 */
const COPY_TIMEOUT_MS = 2000;
/** The game usually copies within a few frames, so check often at first, then back off. */
const FAST_POLL_MS = 5;
const FAST_POLL_FOR_MS = 250;
const POLL_MS = 20;

/**
 * Whether text has the shape of an in-game item copy in any client language: a "Key: value" first
 * line and a "--------" section separator. Used to decide what to take off the clipboard, so it is
 * looser than the parser, which only reads English item text.
 */
export const looksLikeGameCopy = (text: string) =>
  /^[^\r\n]+: [^\r\n]+\r?\n/.test(text) && /\r?\n--------\r?\n/.test(text);

export function createCapture(deps: CaptureDeps): () => Promise<CaptureResult> {
  let busy = false;
  let lastEvent = Number.NEGATIVE_INFINITY;
  let loggedRepeat = false;
  /** A press came in during a capture: run again once it ends. */
  let pressedAgain = false;
  let pressedAt = 0;
  let captures = 0;

  /** Logs a step with the time since the press, to see where a capture spends its time. */
  const log = (step: string) => deps.log(`[+${Math.round(deps.now() - pressedAt)} ms] ${step}`);

  async function run(): Promise<CaptureResult> {
    // Both are quick, so they run side by side. Saving only reads the clipboard, so doing it
    // while the focus check is still out changes nothing if the game turns out not to be focused.
    // The focus answer is then as old as the slower of the two, a few milliseconds.
    const [focused, restore] = await Promise.all([deps.isGameFocused(), deps.snapshot()]);
    log(`game focused: ${focused ? "yes" : "no"}`);
    if (!focused) return "not-focused";
    if (!restore) {
      log("clipboard cannot be saved, so nothing was sent");
      return "clipboard-unsafe";
    }
    const before = await deps.readText();
    /**
     * When the clipboard already holds item text, the game's copy could be that very text and look
     * like no change. Only then is this marker put on the clipboard before the copy, and any text
     * other than the marker is the change. Otherwise the clipboard is left untouched until something
     * new arrives, since restoring a saved clipboard can lose formats it could not read.
     * Readable, in case it is ever seen.
     */
    const marker = looksLikeGameCopy(before)
      ? `POE2 Companion is copying an item (${++captures}-${Math.round(pressedAt)})`
      : null;
    /** What the clipboard holds just before the copy. */
    const baseline = marker ?? before;

    /** The item text the game copied. */
    let copied: string | null = null;
    /** Something else that reached the clipboard during the wait: the user's own copy. */
    let userCopy: string | null = null;
    /** New text with the shape of an item copy is the game's; anything else is the user's. */
    const isNew = (text: string) => text !== baseline && text !== userCopy && text !== "";
    try {
      if (marker !== null) await deps.writeText(marker);
      deps.sendCopy();
      log("copy sent");

      const sentAt = deps.now();
      const deadline = sentAt + COPY_TIMEOUT_MS;
      for (;;) {
        const text = await deps.readText();
        if (isNew(text)) {
          if (looksLikeGameCopy(text)) {
            copied = text;
            break;
          }
          // Plain text only: an image or files copied by the user read as "" and are not kept.
          userCopy = text;
        }
        // A press during the wait does not cut it short: the game's copy for this press could
        // still land, and it must be taken off the clipboard.
        if (deps.now() >= deadline) break;
        await deps.sleep(deps.now() - sentAt < FAST_POLL_FOR_MS ? FAST_POLL_MS : POLL_MS);
      }

      if (copied === null) {
        log(
          userCopy === null
            ? "clipboard changed: no"
            : "copied text is not an item, so it is left on the clipboard",
        );
        return "no-item";
      }
      log("clipboard changed: yes");
      const item = parseItem(copied);
      if (!item.itemClass) {
        log("copied text is not an item the parser can read");
        return "no-item";
      }
      log(`sent to ${deps.onItem(copied, item)} browser tab(s)`);
      return "captured";
    } finally {
      // Takes the marker or the game's copy off the clipboard, even after an error. Whatever the
      // user copied since is kept: if it came before the game's copy, it is put back (as plain
      // text) instead of the snapshot. If the clipboard cannot be read, it is restored anyway,
      // which could undo a copy the user made in the moment after the game's.
      let current: string | null = null;
      try {
        current = await deps.readText();
      } catch {
        log("clipboard could not be read, so it is restored anyway");
      }
      const ours =
        current === null ||
        (marker !== null && current === marker) ||
        current === copied ||
        (copied === null && isNew(current) && looksLikeGameCopy(current));
      if (ours) {
        if (userCopy !== null) await deps.writeText(userCopy);
        else {
          try {
            await restore();
          } catch (error) {
            // At least the text goes back, so neither the marker nor the item stays.
            log("clipboard could not be restored in full, so only its text was put back");
            await deps.writeText(before);
            throw error;
          }
        }
      }
    }
  }

  return async () => {
    const now = deps.now();
    const gap = now - lastEvent;
    lastEvent = now;
    if (gap < REPEAT_GAP_MS) {
      // A held key repeats many times a second, so say this once.
      if (!loggedRepeat) {
        deps.log(
          `hotkey ignored (held down, or pressed again within ${REPEAT_GAP_MS} ms: ${Math.round(gap)} ms)`,
        );
      }
      loggedRepeat = true;
      return "ignored";
    }
    loggedRepeat = false;
    if (busy) {
      // Still one copy per press: this press gets its own capture once the current one ends.
      if (!pressedAgain) deps.log("hotkey pressed during a capture: it runs next");
      pressedAgain = true;
      return "queued";
    }

    busy = true;
    try {
      let result: CaptureResult;
      do {
        pressedAgain = false;
        pressedAt = deps.now();
        log("hotkey pressed");
        result = await run();
      } while (pressedAgain);
      return result;
    } finally {
      busy = false;
    }
  };
}
