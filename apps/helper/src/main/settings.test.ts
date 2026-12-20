import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  isAllowedOrigin,
  isAllowedUrl,
  readSettings,
  validateSettings,
} from "./settings";

describe("validateSettings", () => {
  it("accepts the defaults and an https address", () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toBeNull();
    expect(
      validateSettings({ ...DEFAULT_SETTINGS, hotkey: "F5", appUrl: "https://example.com" }),
    ).toBeNull();
  });

  it.each(["D", "", "Alt+", "Ctrl+Alt+C", "alt+control+c", "Alt+Shift+D", "Shift+Alt+d"])(
    "rejects the hotkey %j",
    (hotkey) => {
      expect(validateSettings({ ...DEFAULT_SETTINGS, hotkey })).not.toBeNull();
    },
  );

  it.each(["not a url", "file:///c:/x", "javascript:alert(1)", "http://example.com"])(
    "rejects the address %j",
    (appUrl) => {
      expect(validateSettings({ ...DEFAULT_SETTINGS, appUrl })).not.toBeNull();
    },
  );
});

it.each([80, 70000, 5000.5, Number.NaN])("rejects the port %j", (port) => {
  expect(validateSettings({ ...DEFAULT_SETTINGS, port })).not.toBeNull();
});

describe("isAllowedOrigin", () => {
  it("needs an exact origin match", () => {
    const app = "http://localhost:3000/some/path";

    expect(isAllowedOrigin("http://localhost:3000", app)).toBe(true);
    expect(isAllowedOrigin("http://localhost:3000/", app)).toBe(false);
    expect(isAllowedOrigin(undefined, app)).toBe(false);
    expect(isAllowedOrigin("null", "file:///x")).toBe(false);
  });
});

describe("readSettings", () => {
  it("keeps the overlay off unless it was turned on", () => {
    expect(readSettings(null).showOverlay).toBe(false);
    expect(readSettings('{"showOverlay":"yes","port":"5000"}')).toEqual(DEFAULT_SETTINGS);
    expect(readSettings('{"showOverlay":true,"port":5000}')).toMatchObject({
      showOverlay: true,
      port: 5000,
    });
  });

  it("falls back to the defaults for missing, broken or invalid files", () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings("{ nope")).toEqual(DEFAULT_SETTINGS);
    expect(readSettings('{"hotkey":5,"appUrl":"file:///x"}')).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps the valid values", () => {
    expect(readSettings('{"hotkey":"Alt+F"}')).toEqual({ ...DEFAULT_SETTINGS, hotkey: "Alt+F" });
  });
});

describe("isAllowedUrl", () => {
  const app = "http://localhost:3000";

  it("allows only the companion app origin", () => {
    expect(isAllowedUrl("http://localhost:3000/item", app)).toBe(true);
    for (const url of [
      "http://localhost:3001/item",
      "https://localhost:3000/item",
      "http://localhost:3000.evil.test/",
      "http://evil.test/?u=http://localhost:3000",
      "file:///c:/windows",
      "nonsense",
    ]) {
      expect(isAllowedUrl(url, app), url).toBe(false);
    }
  });
});
