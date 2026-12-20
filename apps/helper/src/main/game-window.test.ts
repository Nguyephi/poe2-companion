import { describe, expect, it } from "vitest";
import { isPoe2Window } from "./game-window";

describe("isPoe2Window", () => {
  it("accepts the Path of Exile 2 game window", () => {
    expect(isPoe2Window("PathOfExileSteam", "Path of Exile 2")).toBe(true);
    expect(isPoe2Window("PathOfExile", "Path of Exile 2")).toBe(true);
  });

  it.each([
    ["chrome", "Path of Exile 2"],
    ["PathOfExileSteam", "Path of Exile"],
    ["msedge", "Path of Exile 2 wiki"],
    ["", ""],
  ])("rejects process %j with title %j", (processName, title) => {
    expect(isPoe2Window(processName, title)).toBe(false);
  });
});
