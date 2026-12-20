import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "globals.css"), "utf8");

function token(name: string): string {
  const value = new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i").exec(css)?.[1];
  if (!value) throw new Error(`No colour token ${name}`);
  return value;
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi = 0, lo = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT = [
  "foreground",
  "muted",
  "gold",
  "danger",
  "better",
  "worse",
  "rarity-normal",
  "rarity-magic",
  "rarity-rare",
  "rarity-unique",
];

describe("theme", () => {
  it.each(TEXT)("%s text meets WCAG AA (4.5:1) on the page and on panels", (name) => {
    for (const surface of ["background", "surface"]) {
      expect(contrast(token(name), token(surface))).toBeGreaterThanOrEqual(4.5);
    }
  });

  // The name banner mixes a little of the rarity colour into the panel.
  const mix = (colour: string, base: string, share: number) =>
    "#" +
    [1, 3, 5]
      .map((i) => {
        const channel = (hex: string) => parseInt(hex.slice(i, i + 2), 16);
        const value = channel(colour) * share + channel(base) * (1 - share);
        return Math.round(value).toString(16).padStart(2, "0");
      })
      .join("");

  it.each(["rarity-normal", "rarity-magic", "rarity-rare", "rarity-unique"])(
    "keeps the name and base type readable on a %s banner",
    (rarity) => {
      const share = Number(/--banner-tint:\s*(\d+)%/.exec(css)?.[1]) / 100;
      const banner = mix(token(rarity), token("surface"), share);

      for (const text of [rarity, "foreground"]) {
        expect(contrast(token(text), banner)).toBeGreaterThanOrEqual(4.5);
      }
    },
  );

  it("keeps button text readable across the gold gradient", () => {
    for (const stop of ["gold", "gold-deep"]) {
      expect(contrast(token("background"), token(stop))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("underlines the current page with a glow", () => {
    expect(css).toMatch(/\.nav-link\[aria-current="page"\]\s*{[^}]*box-shadow/);
  });

  it("shows a focus ring for keyboard users and calms motion when asked to", () => {
    expect(css).toMatch(/:focus-visible\s*{[^}]*outline:\s*2px solid var\(--color-gold\)/);
    expect(css).toContain("prefers-reduced-motion: reduce");
  });
});
