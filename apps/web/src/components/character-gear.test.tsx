import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CharacterPage from "@/app/character/page";
import { POST } from "@/app/api/weapon-stats/route";
import { FakeSocket, open, receive } from "@/test/fake-helper";
import { SAMPLE_XML, storeSampleCharacter } from "@/test/pob";
import { Providers } from "@/test/providers";
import { forgetWeaponLines } from "@/lib/use-weapon-lines";

beforeEach(() => {
  forgetWeaponLines();
  localStorage.clear();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    POST(new Request(`http://localhost${url}`, init)),
  );
});
afterEach(() => vi.unstubAllGlobals());

const show = () => render(<CharacterPage />, { wrapper: Providers });

describe("Equipped gear page", () => {
  it("says what to do when there is no character yet", () => {
    show();

    expect(screen.getByRole("heading", { level: 1, name: "Equipped gear" })).toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "Equipped gear" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Home/ })).toHaveAttribute("href", "/");
    expect(screen.getByText(/desktop helper/i)).toBeInTheDocument();
  });

  it("shows the character: facts and the 13 equipped items", () => {
    storeSampleCharacter();
    show();

    const list = screen.getByRole("list", { name: "Equipped gear" });
    expect(within(list).getAllByRole("button")).toHaveLength(13);
    expect(screen.getByText("Assassin")).toBeInTheDocument();
    expect(screen.getByText("Level").nextElementSibling).toHaveTextContent("25");
    expect(screen.getByText(/^Imported on /)).toBeInTheDocument();
  });

  it("says where a synced character came from and updates when PoB2 saves", async () => {
    show();
    open();
    receive(
      JSON.stringify({
        type: "build",
        name: "DupeJr",
        savedAt: "2026-12-20T13:09:00.000Z",
        xml: SAMPLE_XML,
      }),
    );

    expect(await screen.findByText(/Synced from PoB2: DupeJr/)).toBeInTheDocument();
    expect(screen.getByText(/updates by itself/i)).toBeInTheDocument();

    receive(
      JSON.stringify({
        type: "build",
        name: "Second",
        savedAt: "2026-12-20T14:00:00.000Z",
        xml: SAMPLE_XML.replace("Pain Veil", "Grim Veil"),
      }),
    );

    expect(await screen.findByText(/Synced from PoB2: Second/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Helmet: .*Grim Veil/ })).toBeInTheDocument();
  });

  it("shows the weapon lines PoB2 lacks on an equipped weapon's tooltip", async () => {
    storeSampleCharacter();
    show();

    fireEvent.click(screen.getByRole("button", { name: /^Weapon 2: / }));

    const tip = await screen.findByRole("tooltip");
    expect(await within(tip).findByText("Attacks per Second:")).toBeInTheDocument();
    expect(within(tip).getByText("1.84")).toBeInTheDocument();
    expect(within(tip).getByText("14.00%")).toBeInTheDocument();
  });

  it("draws each slot by what is in it, and a faint shape in an empty one", async () => {
    storeSampleCharacter();
    show();
    const drawn = (name: RegExp) =>
      screen.getByRole("button", { name }).querySelector("svg")?.getAttribute("data-kind");
    expect(drawn(/^Helmet: /)).toBe("helmet");
    expect(drawn(/^Flask 1: /)).toBe("life-flask");
    expect(drawn(/^Flask 2: /)).toBe("mana-flask");
    expect(screen.getByText("Charm 3: empty")).toBeInTheDocument();
  });

  it("opens a tooltip with a tap, keeps it while a finger scrolls it, and closes it outside", () => {
    storeSampleCharacter();
    show();
    const helmet = screen.getByRole("button", { name: /^Helmet: / });
    const slot = helmet.closest("li")!;
    const touch = (type: string) => {
      const event = new MouseEvent(type, { bubbles: true, relatedTarget: document.body });
      Object.defineProperty(event, "pointerType", { value: "touch" });
      fireEvent(slot, event);
    };
    touch("pointerover");
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.click(helmet);
    touch("pointerout");
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole("tooltip"));
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("asks for weapon lines only for weapons", () => {
    const spy = vi.fn((url: string, init: RequestInit) =>
      POST(new Request(`http://localhost${url}`, init)),
    );
    vi.stubGlobal("fetch", spy);
    storeSampleCharacter();
    show();

    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("still shows the gear when the weapon route fails", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new Error("offline")));
    storeSampleCharacter();
    show();
    await act(async () => {});
    fireEvent.click(screen.getByRole("button", { name: /^Weapon 2: / }));
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    expect(screen.queryByText("Attacks per Second:")).not.toBeInTheDocument();

    expect(
      within(screen.getByRole("list", { name: "Equipped gear" })).getAllByRole("button"),
    ).toHaveLength(13);
  });
});
