import { describe, expect, it } from "vitest";
import { DATA_VERSION } from "./index";

describe("DATA_VERSION", () => {
  it("is a non-empty string", () => {
    expect(DATA_VERSION).toEqual(expect.any(String));
    expect(DATA_VERSION).not.toBe("");
  });
});
