import { existsSync } from "node:fs";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundSetting } from "@/app/settings/background-setting";
import { PORTRAIT_CLASSES, portraitStyle, showClass } from "@/lib/backdrop";
import { CharacterProvider } from "./character-provider";
import { ClassBackdrop } from "./class-backdrop";

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

beforeEach(() => {
  localStorage.clear();
  path.current = "/";
});

const show = () =>
  render(
    <CharacterProvider>
      <ClassBackdrop />
      <BackgroundSetting />
    </CharacterProvider>,
  );
const picture = () => screen.queryByTestId("class-backdrop")?.style.backgroundImage;
const choose = (value: string) =>
  fireEvent.change(screen.getByLabelText("Class shown"), { target: { value } });

describe("class backdrop", () => {
  it("follows the class that is open in the Build Planner", () => {
    show();
    expect(picture()).toBeUndefined();
    act(() => showClass({ className: "Witch", picture: 2 }));
    expect(picture()).toContain("background-witch");
    act(() => showClass({ className: "Monk", picture: 0 }));
    expect(picture()).toContain("background-monk");
  });

  it("stays on the class locked in Settings, until it follows again or is turned off", () => {
    show();
    act(() => showClass({ className: "Witch", picture: 0 }));
    choose("Druid");
    act(() => showClass({ className: "Monk", picture: 0 }));
    expect(picture()).toContain("background-druid");
    choose("follow");
    expect(picture()).toContain("background-monk");
    choose("off");
    expect(picture()).toBeUndefined();
  });

  it("takes a new choice even when the browser cannot save it over the old one", () => {
    show();
    choose("Druid");
    const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    choose("Monk");
    full.mockRestore();
    expect(screen.getByLabelText("Class shown")).toHaveValue("Monk");
    choose("Witch");
    expect(picture()).toContain("background-witch");
  });

  it("is not on the Build Planner, which has the portrait itself", () => {
    path.current = "/tree";
    show();
    act(() => showClass({ className: "Witch", picture: 0 }));
    expect(picture()).toBeUndefined();
  });

  it("ignores a stored class it has no picture of", () => {
    localStorage.setItem("poe2-backdrop-active", "../secret:0");
    localStorage.setItem("poe2-backdrop-choice", "Nobody");
    show();
    expect(picture()).toBeUndefined();
    expect(screen.getByLabelText("Class shown")).toHaveValue("follow");
  });

  it("finds an ascendancy's portrait on the sheet", () => {
    expect(portraitStyle({ className: "Monk", picture: 3 }).backgroundPosition).toBe("100% 100%");
    expect(portraitStyle({ className: "Witch", picture: 4 })).toMatchObject({
      backgroundSize: "300% 200%",
      backgroundPosition: "50% 100%",
    });
  });

  it.each(PORTRAIT_CLASSES)("has a picture of %s", (name) => {
    expect(existsSync(`public/tree-art/background-${name.toLowerCase()}.webp`)).toBe(true);
  });
});
