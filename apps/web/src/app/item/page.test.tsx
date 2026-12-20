import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket, open, sendItem } from "@/test/fake-helper";
import ItemPage from "./page";

const item = `Item Class: Daggers
Rarity: Rare
Carrion Stinger
Crone Knife
--------
Item Level: 8
--------
{ Suffix Modifier "of the Mongoose" (Tier: 8) — Attribute }
+6(5-8) to Dexterity
--------
Mystery line`;

beforeEach(() => {
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
});

afterEach(() => vi.unstubAllGlobals());

describe("Item page", () => {
  it("has no paste box or connect checkbox", () => {
    render(<ItemPage />);

    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: /connect to the desktop helper/i }),
    ).not.toBeInTheDocument();
  });

  it("says how to capture an item before the first one arrives", () => {
    render(<ItemPage />);

    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
    expect(screen.getByText(/Alt\+Shift\+D by default/)).toBeInTheDocument();
  });

  it("shows a breakdown of a captured item, including lines it could not read", () => {
    render(<ItemPage />);
    open();

    sendItem(item);

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Carrion Stinger");
    expect(screen.getByText("Crone Knife")).toBeInTheDocument();
    expect(screen.getByText("+6 to Dexterity")).toBeInTheDocument();
    expect(screen.getByText("Suffix · of the Mongoose · Tier 8 · rolls 5–8")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Unparsed lines" })).toHaveTextContent(
      "Mystery line",
    );
    // The raw text is not shown.
    expect(screen.queryByText(/Item Class: Daggers/)).not.toBeInTheDocument();
  });
});
