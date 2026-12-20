import { act, render, screen, within } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { FakeSocket, open, sendItem } from "@/test/fake-helper";
import BuildsPage from "./builds/page";
import SettingsPage from "./settings/page";
import LootPage from "./loot/page";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

const ring = (name: string) => `Item Class: Rings\nRarity: Rare\n${name}\nIron Ring`;
const app = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
const shownName = () => screen.getByRole("heading", { level: 2 });
const recent = () =>
  within(screen.getByRole("region", { name: "Recent items" }))
    .getAllByRole("button")
    .map((button) => button.textContent);
const latest = () =>
  within(screen.getByRole("banner")).getByRole("link", { name: /^Helper (connected|not running)/ });

beforeEach(() => {
  sessionStorage.clear();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("shared helper feed", () => {
  it.each([
    ["Settings", <SettingsPage key="s" />],
    ["Builds", <BuildsPage key="b" />],
  ])("keeps an item that arrives on the %s page for the Loot page", (_name, page) => {
    const { rerender } = render(app(page));
    open();

    sendItem(ring("Elsewhere"));
    rerender(app(<LootPage />));

    expect(shownName()).toHaveTextContent("Elsewhere");
    expect(recent()).toEqual(["Elsewhere"]);
  });

  it("keeps one connection and the list while moving between pages", () => {
    const { rerender } = render(app(<LootPage />));
    open();
    sendItem(ring("First"));

    rerender(app(<SettingsPage />));
    sendItem(ring("Second"));
    rerender(app(<LootPage />));

    expect(FakeSocket.instances).toHaveLength(1);
    expect(recent()).toEqual(["Second", "First"]);
  });

  it("keeps the list over a reload", () => {
    const before = render(app(<LootPage />));
    open();
    sendItem(ring("First"));
    sendItem(ring("Second"));
    before.unmount();

    render(app(<LootPage />));

    expect(recent()).toEqual(["Second", "First"]);
    expect(shownName()).toHaveTextContent("Second");
  });

  it.each(["not json", '{"a":1}', "[5, null]", '["not an item"]'])(
    "starts empty when the stored list is %j",
    (stored) => {
      sessionStorage.setItem("poe2-captures", stored);

      render(app(<LootPage />));

      expect(screen.queryByRole("region", { name: "Recent items" })).not.toBeInTheDocument();
    },
  );

  it("shows stored items after a reload of the prerendered page, without a mismatch", async () => {
    sessionStorage.setItem("poe2-captures", JSON.stringify([ring("Stored")]));
    const container = document.body.appendChild(document.createElement("div"));
    // What the server sends: it has no stored items.
    container.innerHTML = renderToString(app(<LootPage />));
    expect(container).toHaveTextContent("No item yet");
    const mismatch = vi.fn();

    const root = await act(async () =>
      hydrateRoot(container, app(<LootPage />), { onRecoverableError: mismatch }),
    );

    expect(recent()).toEqual(["Stored"]);
    expect(mismatch).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });

  it("drops duplicates from a stored list", () => {
    sessionStorage.setItem(
      "poe2-captures",
      JSON.stringify([ring("Twice"), ring("Once"), ring("Twice")]),
    );

    render(app(<LootPage />));

    expect(recent()).toEqual(["Twice", "Once"]);
  });

  it("still works when storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    render(app(<LootPage />));
    open();

    sendItem(ring("Unsaved"));

    expect(recent()).toEqual(["Unsaved"]);
  });

  it("shows the connection and the last item in the header, linking to the Loot page", () => {
    render(app(<BuildsPage />));
    expect(latest()).toHaveAccessibleName("Helper not running. No item yet");

    open();
    sendItem(ring("First"));
    sendItem(ring("Second"));

    expect(latest()).toHaveAccessibleName("Helper connected. Second");
    expect(latest()).toHaveAttribute("href", "/loot");
    expect(within(latest()).getByText("Second")).toHaveClass("text-rarity-rare");
  });
});
