import { describe, expect, it } from "vitest";
import carrion from "../fixtures/rare-dagger-carrion-stinger-ctrl-alt-c.txt?raw";
import victory from "../fixtures/rare-dagger-victory-impaler-ctrl-alt-c.txt?raw";
import { itemFingerprint } from "./index";

const ring = "Item Class: Rings\nRarity: Rare\nTest Loop\nIron Ring\n--------\n+10 to Strength";

describe("itemFingerprint", () => {
  it("is a 64-bit id written as 16 hex digits, the same every time", () => {
    expect(itemFingerprint(ring)).toMatch(/^[0-9a-f]{16}$/);
    expect(itemFingerprint(ring)).toBe(itemFingerprint(ring));
  });

  it("ignores line endings and trailing whitespace", () => {
    const messy = ring.replaceAll("\n", "  \r\n") + "\r\n\r\n";

    expect(itemFingerprint(messy)).toBe(itemFingerprint(ring));
  });

  it("differs when a mod differs", () => {
    expect(itemFingerprint(ring.replace("+10", "+11"))).not.toBe(itemFingerprint(ring));
    expect(itemFingerprint(carrion)).not.toBe(itemFingerprint(victory));
  });
});
