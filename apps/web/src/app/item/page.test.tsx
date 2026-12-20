import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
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

// No helper is running in these tests.
beforeAll(() => {
  vi.stubGlobal(
    "WebSocket",
    class {
      close() {}
    },
  );
});

describe("Item page", () => {
  it("shows a breakdown of the pasted item, including lines it could not read", () => {
    render(<ItemPage />);
    expect(screen.queryByRole("heading", { level: 2 })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Item text"), { target: { value: item } });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Carrion Stinger");
    expect(screen.getByText("Crone Knife")).toBeInTheDocument();
    expect(screen.getByText("+6 to Dexterity")).toBeInTheDocument();
    expect(screen.getByText("Suffix · of the Mongoose · Tier 8 · rolls 5–8")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Unparsed lines" })).toHaveTextContent(
      "Mystery line",
    );
  });

  it("says so when the text is not an item", () => {
    render(<ItemPage />);

    fireEvent.change(screen.getByLabelText("Item text"), { target: { value: "hello" } });

    expect(screen.getByRole("alert")).toHaveTextContent("does not look like an item");
  });
});

describe("Item page with the desktop helper", () => {
  it("shows each captured item and stops listening when closed", () => {
    let send: (text: string) => void = () => undefined;
    const unsubscribe = vi.fn();
    window.poe2Helper = {
      onItem: (callback) => {
        send = callback;
        return unsubscribe;
      },
    };

    const { unmount } = render(<ItemPage />);
    expect(screen.getByTestId("drag-bar")).toBeInTheDocument();

    act(() => send(item));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Carrion Stinger");
    act(() => send(item.replace("Carrion Stinger", "Second Item")));
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Second Item");

    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    delete window.poe2Helper;
  });

  it("has no drag bar in a normal browser", () => {
    render(<ItemPage />);

    expect(screen.queryByTestId("drag-bar")).not.toBeInTheDocument();
  });
});
