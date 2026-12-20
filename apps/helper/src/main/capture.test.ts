import { describe, expect, it, vi } from "vitest";
import { createCapture, type CaptureDeps } from "./capture";

const ITEM = "Item Class: Rings\nRarity: Rare\nTest Loop\nIron Ring\n--------\nItem Level: 5";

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
    steps: () => deps.log.mock.calls.map(([step]) => step),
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

  it("does nothing when the game is not focused", async () => {
    const t = setup({ focused: false });

    await expect(t.capture()).resolves.toBe("not-focused");

    expect(t.deps.sendCopy).not.toHaveBeenCalled();
    expect(t.deps.snapshot).not.toHaveBeenCalled();
    expect(t.deps.onItem).not.toHaveBeenCalled();
  });

  it("checks focus again right before the keystroke", async () => {
    const t = setup();
    // Focused when the key is pressed, but the player switches away while the clipboard is saved.
    t.deps.isGameFocused.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await expect(t.capture()).resolves.toBe("not-focused");

    expect(t.deps.sendCopy).not.toHaveBeenCalled();
    expect(t.restore).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("my notes");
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

    expect(t.steps()).toEqual(["hotkey ignored (held down, or pressed again too quickly)"]);
  });

  it("does nothing when the clipboard does not change", async () => {
    const t = setup({ copied: null });

    await expect(t.capture()).resolves.toBe("no-item");

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
    expect(t.restore).not.toHaveBeenCalled();
    expect(t.deps.onItem).not.toHaveBeenCalled();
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
      if (step === "clipboard changed: no") t.setClipboard(ITEM);
    });

    await expect(t.capture()).resolves.toBe("no-item");

    expect(t.restore).toHaveBeenCalledTimes(1);
    expect(t.clipboard()).toBe("my notes");
  });

  it("leaves an unchanged clipboard alone when a read fails during the wait", async () => {
    const t = setup({ copied: null });
    t.deps.sendCopy.mockImplementationOnce(() => {
      t.deps.readText.mockRejectedValueOnce(new Error("clipboard busy"));
    });

    await expect(t.capture()).rejects.toThrow("clipboard busy");

    expect(t.restore).not.toHaveBeenCalled();
    expect(t.deps.writeText).not.toHaveBeenCalled();
    expect(t.clipboard()).toBe("my notes");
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
    expect(t.deps.writeText).toHaveBeenCalledExactlyOnceWith("copied by the user");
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
    t.advance(1000); // longest Windows repeat delay
    await expect(t.capture()).resolves.toBe("ignored");
    for (let i = 0; i < 30; i++) {
      t.advance(400); // slowest Windows repeat rate
      await expect(t.capture()).resolves.toBe("ignored");
    }

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
  });

  it("captures again after the key has been quiet", async () => {
    const t = setup();

    await t.capture();
    t.advance(1500);
    await t.capture();

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(2);
  });

  it("ignores a press while a capture is still running", async () => {
    const t = setup();
    let release: ((focused: boolean) => void) | undefined;
    t.deps.isGameFocused.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => (release = resolve)),
    );

    const first = t.capture();
    t.advance(5000);
    await expect(t.capture()).resolves.toBe("ignored");
    release?.(true);
    await first;

    expect(t.deps.sendCopy).toHaveBeenCalledTimes(1);
  });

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
