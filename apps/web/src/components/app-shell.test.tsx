import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket } from "@/test/fake-helper";
import { AppShell } from "./app-shell";

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

beforeEach(() => vi.stubGlobal("WebSocket", FakeSocket));

afterEach(() => {
  vi.unstubAllGlobals();
  path.current = "/";
});

const nav = () => screen.getByRole("navigation", { name: "Main" });

describe("app shell", () => {
  it("links to every section from the header", () => {
    render(<AppShell>content</AppShell>);

    expect(
      within(nav())
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Home", "/"],
      ["Equipped gear", "/character"],
      ["Loot appraisal", "/loot"],
      ["Builds", "/builds"],
      ["Passive tree", "/tree"],
      ["Settings", "/settings"],
    ]);
  });

  it("marks only the current page", () => {
    path.current = "/loot";
    render(<AppShell>content</AppShell>);

    const current = within(nav())
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Loot appraisal"]);
  });

  it("has banner, navigation, main and footer landmarks, and a skip link to the content", () => {
    render(<AppShell>content</AppShell>);

    expect(screen.getByRole("banner")).toContainElement(nav());
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("main")).toHaveTextContent("content");
    expect(screen.getByRole("contentinfo")).toHaveTextContent("not affiliated");

    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(screen.getAllByRole("link")[0]).toBe(skip);
    expect(skip).toHaveAttribute("href", "#content");
    expect(screen.getByRole("main")).toHaveAttribute("id", "content");
    // Focusable, so the skip link moves keyboard focus and not only the scroll position.
    expect(screen.getByRole("main")).toHaveAttribute("tabindex", "-1");
  });
});
