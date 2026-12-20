import { describe, expect, it, vi } from "vitest";
import { registerOnlyHotkey, restoreHotkey } from "./hotkey";

function fakeShortcuts(refuse: string[] = []) {
  const registered = new Set<string>();
  return {
    registered,
    unregisterAll: vi.fn(() => registered.clear()),
    register: vi.fn((accelerator: string) => {
      if (refuse.includes(accelerator)) return false;
      registered.add(accelerator);
      return true;
    }),
  };
}

describe("registerOnlyHotkey", () => {
  it("registers exactly one global hotkey, the configured one", () => {
    const shortcuts = fakeShortcuts();
    const capture = () => undefined;

    expect(registerOnlyHotkey(shortcuts, "Alt+Shift+D", capture)).toBeNull();

    expect(shortcuts.register).toHaveBeenCalledTimes(1);
    expect(shortcuts.register).toHaveBeenCalledWith("Alt+Shift+D", capture);
    expect([...shortcuts.registered]).toEqual(["Alt+Shift+D"]);
  });

  it("drops the previous hotkey when it changes, so only one is ever active", () => {
    const shortcuts = fakeShortcuts();
    registerOnlyHotkey(shortcuts, "Alt+Shift+D", () => undefined);

    registerOnlyHotkey(shortcuts, "F6", () => undefined);

    expect([...shortcuts.registered]).toEqual(["F6"]);
  });

  it("explains when Windows or another program has the hotkey", () => {
    const shortcuts = fakeShortcuts(["Alt+Shift+D"]);

    expect(registerOnlyHotkey(shortcuts, "Alt+Shift+D", () => undefined)).toMatch(
      /Alt\+Shift\+D is already used/,
    );
    expect(shortcuts.registered.size).toBe(0);
  });
});

describe("restoreHotkey", () => {
  it("puts the previous hotkey back quietly", () => {
    const shortcuts = fakeShortcuts();
    const notify = vi.fn();

    expect(restoreHotkey(shortcuts, "Alt+Shift+D", () => undefined, notify)).toBe(true);

    expect([...shortcuts.registered]).toEqual(["Alt+Shift+D"]);
    expect(notify).not.toHaveBeenCalled();
  });

  it("tells the user when that fails too and no hotkey is left", () => {
    const shortcuts = fakeShortcuts(["Alt+Shift+D"]);
    const notify = vi.fn();

    expect(restoreHotkey(shortcuts, "Alt+Shift+D", () => undefined, notify)).toBe(false);

    expect(shortcuts.registered.size).toBe(0);
    expect(notify).toHaveBeenCalledExactlyOnceWith(
      "No capture hotkey",
      expect.stringMatching(/Alt\+Shift\+D could not be registered again.*no capture hotkey/),
    );
  });
});
