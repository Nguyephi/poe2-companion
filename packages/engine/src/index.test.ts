import { describe, expect, it } from "vitest";
import { applyModifiers } from "./index";

describe("applyModifiers", () => {
  it("returns base + flat when there are no modifiers", () => {
    expect(applyModifiers(100, 20, [], [])).toBe(120);
  });

  it("sums increased modifiers additively", () => {
    // (100) * (1 + (50 + 30) / 100) = 180
    expect(applyModifiers(100, 0, [50, 30], [])).toBeCloseTo(180);
  });

  it("multiplies more modifiers separately", () => {
    // 100 * 1.5 * 1.2 = 180
    expect(applyModifiers(100, 0, [], [50, 20])).toBeCloseTo(180);
  });

  it("combines flat, increased and more in order", () => {
    // (100 + 50) * (1 + 0.5) * 1.2 = 270
    expect(applyModifiers(100, 50, [50], [20])).toBeCloseTo(270);
  });
});
