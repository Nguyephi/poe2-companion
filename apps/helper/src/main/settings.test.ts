import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETTINGS,
  isAllowedOrigin,
  readSettings,
  serializeSettings,
  validateSettings,
} from "./settings";

describe("validateSettings", () => {
  it("accepts the defaults and an https address", () => {
    expect(validateSettings(DEFAULT_SETTINGS)).toBeNull();
    expect(
      validateSettings({ ...DEFAULT_SETTINGS, hotkey: "F5", appUrl: "https://example.com" }),
    ).toBeNull();
  });

  it.each(["D", "", "Alt+", "Ctrl+Alt+C", "alt+control+c", "Ctrl+Alt+Shift+C"])(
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

describe("pobFolder", () => {
  it.each([
    "",
    String.raw`C:\Users\me\OneDrive\Documents\Path of Building (PoE2)\Builds`,
    "D:/Games/PoB/",
    "e:\\x",
  ])("accepts %j", (pobFolder) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, pobFolder })).toBeNull();
  });

  it.each([
    "Builds",
    String.raw`\Builds`,
    "/builds",
    "C:Builds",
    String.raw`\\server`,
    String.raw`\\?\C:\x`,
    // Network shares: Windows would connect to the server over SMB.
    String.raw`\\nas\share\builds`,
    "//nas/share/builds",
    // Drive roots: the watcher would watch the whole drive.
    "e:\\",
    "C:/",
    "C:\\\\",
    "C:\\Users\\..",
    "C:/.",
    "C:\\bad\u0000name",
    "C:\\new\nline",
    "C:\\a<b",
    "C:\\a|b",
    "file:///C:/x",
    "C:\\" + "x".repeat(258),
  ])("rejects %j", (pobFolder) => {
    expect(validateSettings({ ...DEFAULT_SETTINGS, pobFolder })).not.toBeNull();
  });

  it("allows up to 260 characters", () => {
    expect(
      validateSettings({ ...DEFAULT_SETTINGS, pobFolder: "C:\\" + "x".repeat(257) }),
    ).toBeNull();
  });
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
  it("uses F8 by default (D is a movement key, and a bare F key keeps Ctrl free)", () => {
    expect(readSettings(null).hotkey).toBe("F8");
  });

  it("keeps a saved hotkey as it is, including the old default Alt+Shift+D", () => {
    for (const hotkey of ["Ctrl+D", "Alt+Shift+D", "Ctrl+Shift+F"]) {
      const saved = serializeSettings({ ...DEFAULT_SETTINGS, hotkey });
      expect(readSettings(saved).hotkey).toBe(hotkey);
    }
  });

  it("moves an old file off Alt+D and drops the overlay setting", () => {
    const old =
      '{"hotkey":"Alt+D","appUrl":"http://localhost:3000","showOverlay":true,"port":5000}';

    expect(readSettings(old)).toEqual({ ...DEFAULT_SETTINGS, port: 5000 });
  });

  it("moves a version 2 file off the old default Ctrl+D to F8, keeping its other values", () => {
    const old = JSON.stringify({
      version: 2,
      hotkey: "Ctrl+D",
      appUrl: "http://localhost:3000",
      port: 5000,
    });

    expect(readSettings(old)).toEqual({ ...DEFAULT_SETTINGS, port: 5000 });
  });

  it("moves a file from before versions, with Alt+D, to F8 as well", () => {
    expect(readSettings('{"hotkey":"Alt+D"}').hotkey).toBe("F8");
  });

  it("keeps Alt+D in a version 2 file (it was chosen there, not a default)", () => {
    expect(readSettings('{"version":2,"hotkey":"Alt+D"}').hotkey).toBe("Alt+D");
  });

  it("ignores a non-string hotkey in a version 2 file", () => {
    expect(readSettings('{"version":2,"hotkey":5}').hotkey).toBe("F8");
  });

  it("does not touch a file from a newer version", () => {
    expect(readSettings('{"version":5,"hotkey":"Ctrl+D"}').hotkey).toBe("Ctrl+D");
  });

  it("keeps Ctrl+D in a version 3 file (the move to F8 was for versions below 3)", () => {
    expect(readSettings('{"version":3,"hotkey":"Ctrl+D"}').hotkey).toBe("Ctrl+D");
  });

  it("keeps Ctrl+D when it was chosen after the change", () => {
    const saved = serializeSettings({ ...DEFAULT_SETTINGS, hotkey: "Ctrl+D" });

    expect(readSettings(saved).hotkey).toBe("Ctrl+D");
    expect(JSON.parse(saved)).toMatchObject({ version: 4 });
  });

  it("keeps Alt+D when it was chosen after the change", () => {
    const saved = serializeSettings({ ...DEFAULT_SETTINGS, hotkey: "Alt+D" });

    expect(readSettings(saved).hotkey).toBe("Alt+D");
  });

  it("falls back to the defaults for missing, broken or invalid files", () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings("{ nope")).toEqual(DEFAULT_SETTINGS);
    expect(readSettings('{"hotkey":5,"appUrl":"file:///x"}')).toEqual(DEFAULT_SETTINGS);
  });

  it("holds exactly one hotkey and drops keys from older versions", () => {
    const old = JSON.stringify({
      hotkey: "Ctrl+D",
      overlayHotkey: "Alt+D",
      showOverlay: true,
      appUrl: "http://localhost:3000",
      port: 47321,
    });

    const keys = ["appUrl", "hotkey", "pobFolder", "port"];
    expect(Object.keys(readSettings(old)).sort()).toEqual(keys);
    expect(Object.keys(DEFAULT_SETTINGS).sort()).toEqual(keys);
  });

  it("reads a version 3 file without a PoB2 folder as automatic, keeping its values", () => {
    const old = JSON.stringify({
      version: 3,
      hotkey: "Ctrl+Shift+F",
      appUrl: "http://localhost:3000",
      port: 5000,
    });

    const read = readSettings(old);

    expect(read).toEqual({ ...DEFAULT_SETTINGS, hotkey: "Ctrl+Shift+F", port: 5000 });
    expect(read.pobFolder).toBe("");
    expect(JSON.parse(serializeSettings(read))).toMatchObject({ version: 4, pobFolder: "" });
  });

  it("keeps a valid PoB2 folder and drops an invalid one", () => {
    const folder = String.raw`D:\PoB\Builds`;
    expect(
      readSettings(serializeSettings({ ...DEFAULT_SETTINGS, pobFolder: folder })).pobFolder,
    ).toBe(folder);
    expect(readSettings(JSON.stringify({ version: 4, pobFolder: "relative" })).pobFolder).toBe("");
    expect(readSettings('{"version":4,"pobFolder":5}').pobFolder).toBe("");
  });

  it("keeps the valid values", () => {
    expect(readSettings('{"hotkey":"Alt+F"}')).toEqual({ ...DEFAULT_SETTINGS, hotkey: "Alt+F" });
  });
});
