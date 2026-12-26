import { describe, expect, it } from "vitest";
import { LOCK_COLOURS, tintsOf, toggleStatLock, type StatLock } from "./stat-locks";

const lock = (...keys: string[]) =>
  keys.reduce<StatLock[]>((locks, key) => toggleStatLock(locks, key) ?? locks, []);

describe("stat locks", () => {
  it("gives each stat its own colour, and keeps the others' when one goes", () => {
    const three = lock("a", "b", "c");
    expect(three.map((l) => l.colour)).toEqual(LOCK_COLOURS.slice(0, 3));
    const two = toggleStatLock(three, "b")!;
    expect(two).toEqual([three[0], three[2]]);
    expect(toggleStatLock(two, "d")!.at(-1)).toEqual({ key: "d", colour: LOCK_COLOURS[1] });
  });

  it("refuses one more than there are colours", () => {
    const all = lock(...LOCK_COLOURS.map((_, at) => `s${at}`));
    expect(toggleStatLock(all, "more")).toBeNull();
    expect(toggleStatLock(all, "s0")).toHaveLength(LOCK_COLOURS.length - 1);
  });

  it("colours a node once for each of its locked stats", () => {
    const tints = tintsOf(
      lock("a", "b"),
      new Map([
        ["a", [1, 2]],
        ["b", [2]],
        ["c", [3]],
      ]),
    );
    expect(tints).toEqual(
      new Map([
        [1, [LOCK_COLOURS[0]]],
        [2, [LOCK_COLOURS[0], LOCK_COLOURS[1]]],
      ]),
    );
  });
});
