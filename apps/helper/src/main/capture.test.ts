import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { createCapture, type CaptureDeps } from "./capture";

const ITEM = "Item Class: Rings\nRarity: Rare\nTest Loop\nIron Ring\n--------\nItem Level: 5";

/** A real item copy, with the CRLF line endings of the Windows clipboard. */
const realCopy = (name: string) =>
  readFileSync(
    new URL(`../../../../packages/items/fixtures/${name}-ctrl-alt-c.txt`, import.meta.url),
    "utf8",
  ).replace(/\r?\n/g, "\r\n");

/** A fake game and clipboard. `copied` is what the game puts on the clipboard when asked. */
function setup({ focused = true, copied = ITEM as string | null, previous = "my notes" } = {}) {
  let clipboard = previous;
  let time = 10_000;
  const restore = vi.fn(async () => {
    clipboard = previous;
  });
  const deps = {
    isGameFocused: vi.fn(async () => focused),
    readText: vi.fn(async () => clipboard),
    snapshot: vi.fn(async (): Promise<typeof restore | null> => restore),
    writeText: vi.fn(async (text: string) => {
      clipboard = text;
    }),
    sendCopy: vi.fn(() => {
      if (copied !== null) clipboard = copied;
    }),
    sleep: vi.fn(async (ms: number) => {
      time += ms;
    }),
    now: () => time,
    onItem: vi.fn(() => 1),
    log: vi.fn<(step: string) => void>(),
  } satisfies CaptureDeps;

  return {
    deps,
    restore,
    capture: createCapture(deps),
    clipboard: () => clipboard,
    setClipboard: (text: string) => (clipboard = text),
    /** The logged steps without their timing. */
    steps: () => deps.log.mock.calls.map(([step]) => step.replace(/^\[\+\d+ ms\] /, "")),
    lines: () => deps.log.mock.calls.map(([step]) => step),
    advance: (ms: number) => (time += ms),
  };
}

describe("createCapture", () => {
  it("sends one copy keystroke, emits the item and restores the clipboard", async () => {
    const t = setup();

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
    expect(t.deps.onItem).toHaveBeenCalledExactlyOnceWith(
      ITEM,
      expect.objectContaining({ name: "Test Loop" }),
    );
    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe("my notes");
  });

  it("captures an item whose text is already on the clipboard", async () => {
    // For example after pressing Ctrl+Alt+C on it by hand.
    const t = setup({ previous: ITEM, copied: ITEM });

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
    expect(t.deps.onItem).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe(ITEM);
  });

  it("loads a real Windows item copy that is already on the clipboard and leaves it there", async () => {
    const item = realCopy("rare-helmet-pain-veil");
    const t = setup({ previous: item, copied: item });

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
    expect(t.deps.onItem).toHaveBeenCalledExactlyOnceWith(
      item,
      expect.objectContaining({ name: "Pain Veil" }),
    );
    // Restored from the snapshot, so formats other than plain text come back too.
    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe(item);
  });

  it("does nothing when the game is not focused", async () => {
    const t = setup({ focused: false });

    await expect(t.capture()).resolves.toBe("not-focused");

    expect(t.deps.sendCopy).not.toHaveBeenCalled();
    expect(t.restore).not.toHaveBeenCalled();
    expect(t.deps.onItem).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("my notes");
  });

  it("checks focus once, while the clipboard is being saved", async () => {
    const t = setup();
    let answer: ((focused: boolean) => void) | undefined;
    t.deps.isGameFocused.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (answer = resolve)),
    );

    const capture = t.capture();
    await vi.waitFor(() => expect(t.deps.snapshot).toHaveBeenCalled());
    expect(t.deps.sendCopy).not.toHaveBeenCalled();
    answer?.(true);

    await expect(capture).resolves.toBe("captured");
    expect(t.deps.isGameFocused).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when the clipboard cannot be saved", async () => {
    const t = setup();
    t.deps.snapshot.mockResolvedValueOnce(null);

    await expect(t.capture()).resolves.toBe("clipboard-unsafe");

    expect(t.deps.sendCopy).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("my notes");
  });

  it("restores the clipboard when reading it fails after the copy", async () => {
    const t = setup();
    t.deps.sendCopy.mockImplementationOnce(() => {
      t.setClipboard(ITEM);
      t.deps.readText.mockRejectedValueOnce(new Error("clipboard busy"));
    });

    await expect(t.capture()).rejects.toThrow("clipboard busy");

    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe("my notes");
  });

  it("does not overwrite something the user copied during the capture", async () => {
    const t = setup();
    t.deps.onItem.mockImplementationOnce(() => {
      t.setClipboard("copied by the user");
      return 1;
    });

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.restore).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("copied by the user");
  });

  it("logs each step of a capture", async () => {
    const t = setup();

    await t.capture();

    expect(t.steps()).toEqual([
      "hotkey pressed",
      "game focused: yes",
      "copy sent",
      "clipboard changed: yes",
      "sent to 1 browser tab(s)",
    ]);
  });

  it("logs why nothing was captured", async () => {
    const unfocused = setup({ focused: false });
    await unfocused.capture();
    expect(unfocused.steps()).toEqual(["hotkey pressed", "game focused: no"]);

    const unchanged = setup({ copied: null });
    await unchanged.capture();
    expect(unchanged.steps()).toContain("clipboard changed: no");
  });

  it("logs a held hotkey only once", async () => {
    const t = setup();
    await t.capture();
    t.deps.log.mockClear();

    for (let i = 0; i < 5; i++) {
      t.advance(100);
      await t.capture();
    }

    expect(t.steps()).toEqual([
      "hotkey ignored (held down, or pressed again within 280 ms: 100 ms)",
    ]);
  });

  it("never touches a clipboard without item text when the game copies nothing", async () => {
    const t = setup({ copied: null });

    await expect(t.capture()).resolves.toBe("no-item");

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
    expect(t.deps.writeText).not.toHaveBeenCalled();
    expect(t.restore).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("my notes");
    expect(t.deps.onItem).not.toHaveBeenCalled();
  });

  it("marks a clipboard holding item text after saving it and before the copy, and never leaves the mark", async () => {
    const t = setup({ previous: ITEM });
    let atCopy = "";
    t.deps.sendCopy.mockImplementationOnce(() => {
      atCopy = t.clipboard();
      t.setClipboard(ITEM);
    });

    await t.capture();

    expect(atCopy).toMatch(/^POE2 Companion is copying an item/);
    const [saved] = t.deps.snapshot.mock.invocationCallOrder;
    const [marked] = t.deps.writeText.mock.invocationCallOrder;
    expect(saved).toBeLessThan(marked ?? 0);
    expect(t.clipboard()).toBe(ITEM);
  });

  it("does not send the copy when the mark cannot be written", async () => {
    const t = setup({ previous: ITEM });
    t.deps.writeText.mockRejectedValueOnce(new Error("clipboard busy"));

    await expect(t.capture()).rejects.toThrow("clipboard busy");

    expect(t.deps.sendCopy).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe(ITEM);
  });

  it("puts the old text back if restoring fails, so the mark never stays", async () => {
    const t = setup({ previous: ITEM, copied: null });
    t.restore.mockRejectedValueOnce(new Error("cannot write formats"));

    await expect(t.capture()).rejects.toThrow("cannot write formats");

    expect(t.clipboard()).toBe(ITEM);
  });

  it("keeps a user copy made during the wait when item text was already on the clipboard", async () => {
    const t = setup({ previous: ITEM });
    slowGame(t, 300, (waited) => {
      if (waited === 100) t.setClipboard("copied by the user");
    });

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.clipboard()).toBe("copied by the user");
  });

  it("leaves text that is not an item alone, since it may be the user's own copy", async () => {
    const t = setup({ copied: "something else" });

    await expect(t.capture()).resolves.toBe("no-item");

    expect(t.restore).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("something else");
    expect(t.deps.onItem).not.toHaveBeenCalled();
  });

  /** The game's copy lands `delay` ms after the keystroke; `during` runs on each wait. */
  function slowGame(t: ReturnType<typeof setup>, delay: number, during?: (waited: number) => void) {
    let waited = 0;
    t.deps.sendCopy.mockImplementation(() => undefined);
    t.deps.sleep.mockImplementation(async (ms: number) => {
      t.advance(ms);
      waited += ms;
      during?.(waited);
      if (waited >= delay && waited - ms < delay) t.setClipboard(ITEM);
    });
  }

  it("captures and restores when the game copies slowly, never leaving the item text behind", async () => {
    const t = setup();
    slowGame(t, 1200);

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
    expect(t.deps.onItem).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe("my notes");
  });

  it("keeps what the user copied during the wait, even if the game's copy lands after it", async () => {
    const t = setup();
    slowGame(t, 300, (waited) => {
      if (waited === 100) t.setClipboard("copied by the user");
    });

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
    expect(t.restore).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("copied by the user");
  });

  it("keeps what the user copied during the wait when the game copies nothing", async () => {
    const t = setup({ copied: null });
    t.deps.sleep.mockImplementation(async (ms: number) => {
      t.advance(ms);
      t.setClipboard("copied by the user");
    });

    await expect(t.capture()).resolves.toBe("no-item");

    expect(t.restore).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("copied by the user");
  });

  it("restores a game copy the parser cannot read, such as from a non-English client", async () => {
    const french =
      "Classe d'objet: Anneaux\nRareté: Rare\nBoucle d'essai\nAnneau de fer\n--------\nNiveau d'objet: 5";
    const t = setup({ copied: french });

    await expect(t.capture()).resolves.toBe("no-item");

    expect(t.deps.onItem).not.toHaveBeenCalled();
    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe("my notes");
  });

  it("restores a game copy that lands just after the wait ends", async () => {
    const t = setup({ copied: null });
    t.deps.log.mockImplementation((step) => {
      if (step.endsWith("clipboard changed: no")) t.setClipboard(ITEM);
    });

    await expect(t.capture()).resolves.toBe("no-item");

    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe("my notes");
  });

  it("takes the mark off when a read fails during the wait", async () => {
    const t = setup({ previous: ITEM, copied: null });
    t.deps.sendCopy.mockImplementationOnce(() => {
      t.deps.readText.mockRejectedValueOnce(new Error("clipboard busy"));
    });

    await expect(t.capture()).rejects.toThrow("clipboard busy");

    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe(ITEM);
  });

  it("leaves an unchanged clipboard without item text alone when a read fails during the wait", async () => {
    const t = setup({ copied: null });
    t.deps.sendCopy.mockImplementationOnce(() => {
      t.deps.readText.mockRejectedValueOnce(new Error("clipboard busy"));
    });

    await expect(t.capture()).rejects.toThrow("clipboard busy");

    expect(t.restore).not.toHaveBeenCalled();
    expect(t.deps.writeText).not.toHaveBeenCalled();
  });

  it("puts the user's copy back when the final read fails after they copied during the wait", async () => {
    const t = setup();
    slowGame(t, 300, (waited) => {
      if (waited === 100) t.setClipboard("copied by the user");
    });
    t.deps.onItem.mockImplementationOnce(() => {
      t.deps.readText.mockRejectedValueOnce(new Error("clipboard busy"));
      return 1;
    });

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.restore).not.toHaveBeenCalled();
    expect(t.deps.writeText).toHaveBeenLastCalledWith("copied by the user");
    expect(t.clipboard()).toBe("copied by the user");
  });

  it("still restores when the final clipboard read fails", async () => {
    const t = setup();
    t.deps.onItem.mockImplementationOnce(() => {
      t.deps.readText.mockRejectedValueOnce(new Error("clipboard busy"));
      return 1;
    });

    await expect(t.capture()).resolves.toBe("captured");

    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe("my notes");
  });

  it("sends only once while a held hotkey auto-repeats", async () => {
    const t = setup();

    await t.capture(); // initial press
    t.advance(250); // shortest Windows repeat delay
    await expect(t.capture()).resolves.toBe("ignored");
    for (let i = 0; i < 90; i++) {
      t.advance(33); // default Windows repeat rate, about 30 a second
      await expect(t.capture()).resolves.toBe("ignored");
    }

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
  });

  it("captures every deliberate press, even 300 ms apart", async () => {
    const t = setup();

    for (const gap of [0, 400, 400, 300, 300]) {
      t.advance(gap);
      await expect(t.capture()).resolves.toBe("captured");
    }

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(5);
  });

  it("passes on each item in order for quick presses over different items", async () => {
    const t = setup();
    const items = [
      "rare-helmet-pain-veil",
      "rare-dagger-carrion-stinger",
      "rare-dagger-victory-impaler",
    ].map(realCopy);

    for (const [index, item] of items.entries()) {
      t.deps.sendCopy.mockImplementationOnce(() => t.setClipboard(item));
      t.advance(300);
      await expect(t.capture()).resolves.toBe("captured");
      expect(t.deps.sendCopy).toHaveBeenCalledTimes(index + 1);
      expect(t.deps.onItem).toHaveBeenCalledTimes(index + 1);
      expect(t.deps.onItem).toHaveBeenLastCalledWith(item, expect.anything());
    }

    expect(t.clipboard()).toBe("my notes");
  });

  it("passes on the first item, then the second, when pressed again during a capture", async () => {
    const t = setup();
    const first = realCopy("rare-helmet-pain-veil");
    const second = realCopy("rare-dagger-carrion-stinger");
    t.deps.sendCopy
      .mockImplementationOnce(() => t.setClipboard(first))
      .mockImplementationOnce(() => t.setClipboard(second));
    let release: ((focused: boolean) => void) | undefined;
    t.deps.isGameFocused.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (release = resolve)),
    );

    const capture = t.capture();
    t.advance(300);
    await expect(t.capture()).resolves.toBe("queued");
    release?.(true);
    await capture;

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(2);
    expect(t.deps.onItem.mock.calls).toEqual([
      [first, expect.anything()],
      [second, expect.anything()],
    ]);
    expect(t.clipboard()).toBe("my notes");
  });

  it("does not lock the key out after a press over nothing", async () => {
    const t = setup({ copied: null });
    await expect(t.capture()).resolves.toBe("no-item");

    t.deps.sendCopy.mockImplementation(() => t.setClipboard(ITEM));
    t.advance(300);

    await expect(t.capture()).resolves.toBe("captured");
  });

  it("logs the time since the press on each step", async () => {
    const t = setup();
    slowGame(t, 100);

    await t.capture();

    expect(t.lines()).toEqual([
      "[+0 ms] hotkey pressed",
      "[+0 ms] game focused: yes",
      "[+0 ms] copy sent",
      "[+100 ms] clipboard changed: yes",
      "[+100 ms] sent to 1 browser tab(s)",
    ]);
  });

  it("checks the clipboard every 5 ms at first, then every 20 ms", async () => {
    const t = setup({ copied: null });

    await t.capture();

    const waits = t.deps.sleep.mock.calls.map(([ms]) => ms);
    expect(waits[0]).toBe(5);
    expect(waits.at(-1)).toBe(20);
    expect(waits.reduce((sum, ms) => sum + ms, 0)).toBeGreaterThanOrEqual(2000);
  });

  it("captures again after the key has been quiet", async () => {
    const t = setup();

    await t.capture();
    t.advance(1500);
    await t.capture();

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(2);
  });

  it("runs a press made during a capture as soon as that capture ends", async () => {
    const t = setup();
    let release: ((focused: boolean) => void) | undefined;
    t.deps.isGameFocused.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (release = resolve)),
    );

    const first = t.capture();
    t.advance(400);
    await expect(t.capture()).resolves.toBe("queued");
    release?.(true);
    await first;

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(2);
  });

  it("runs a press made during the wait only after the wait ends, so a slow copy is still cleaned up", async () => {
    const t = setup();
    const start = t.deps.now();
    let second: Promise<unknown> | undefined;
    let copies = 0;
    t.deps.sendCopy.mockImplementation(() => void copies++);
    t.deps.sleep.mockImplementation(async (ms: number) => {
      const was = t.deps.now() - start;
      t.advance(ms);
      const at = t.deps.now() - start;
      // A deliberate second press 400 ms in; the game's first copy only lands at 1200 ms.
      if (!second && at >= 400) second = t.capture();
      if (copies === 1 && was < 1200 && at >= 1200) t.setClipboard(ITEM);
      // The second copy is quick.
      if (copies === 2 && t.clipboard() === "my notes") {
        t.setClipboard(ITEM.replace("5", "6"));
      }
    });

    await expect(t.capture()).resolves.toBe("captured");

    await expect(second).resolves.toBe("queued");
    expect(t.deps.sendCopy).toHaveBeenCalledTimes(2);
    expect(t.deps.onItem).toHaveBeenCalledTimes(2);
    expect(t.clipboard()).toBe("my notes");
  });

  it("sends one extra copy however many presses come in during a capture", async () => {
    const t = setup();
    let release: ((focused: boolean) => void) | undefined;
    t.deps.isGameFocused.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (release = resolve)),
    );

    const first = t.capture();
    t.advance(400);
    await t.capture();
    t.advance(400);
    await t.capture();
    release?.(true);
    await first;

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(2);
  });

  it("sends nothing when saving the clipboard fails, and can capture again", async () => {
    const t = setup();
    t.deps.snapshot.mockRejectedValueOnce(new Error("clipboard busy"));

    await expect(t.capture()).rejects.toThrow("clipboard busy");
    expect(t.deps.sendCopy).not.toHaveBeenCalled();

    t.advance(400);
    await expect(t.capture()).resolves.toBe("captured");
  });

  // Needs a decision: Windows' first auto-repeat (500 ms by default) looks like a deliberate press.
  it.todo("sends one copy for a held key with the default 500 ms Windows repeat delay");

  it("can capture again after a failure", async () => {
    const t = setup();
    t.deps.sendCopy.mockImplementationOnce(() => {
      throw new Error("no input");
    });

    await expect(t.capture()).rejects.toThrow("no input");
    t.advance(1500);

    await expect(t.capture()).resolves.toBe("captured");
  });
});
