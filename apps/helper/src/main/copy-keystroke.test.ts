import { describe, expect, it } from "vitest";
import { sendCopyKeystroke } from "./copy-keystroke";

const KEYS = { C: 1, Ctrl: 2, Alt: 3, Shift: 4, ShiftRight: 5 };

describe("sendCopyKeystroke", () => {
  it("releases a held Shift, then sends exactly one Ctrl+Alt+C", () => {
    const events: unknown[] = [];

    sendCopyKeystroke(
      {
        keyToggle: (key, toggle) => events.push([toggle, key]),
        keyTap: (key, modifiers) => events.push(["tap", key, modifiers]),
      },
      KEYS,
    );

    expect(events).toEqual([
      ["up", KEYS.Shift],
      ["up", KEYS.ShiftRight],
      ["tap", KEYS.C, [KEYS.Ctrl, KEYS.Alt]],
    ]);
  });
});
