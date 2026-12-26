import { fireEvent, render, screen, within } from "@testing-library/react";
import { Blob as NodeBlob } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodePob, SAMPLE_CODE } from "@/test/pob";
import { CharacterProvider } from "./character-provider";
import { MyCharacter } from "./my-character";

beforeEach(() => {
  localStorage.clear();
  // jsdom's Blob has no stream(); browsers and Node do.
  vi.stubGlobal("Blob", NodeBlob);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const show = () => render(<MyCharacter />, { wrapper: CharacterProvider });
const box = () => screen.getByRole("textbox", { name: "PoB2 code" });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

function importCode(code: string) {
  fireEvent.change(box(), { target: { value: code } });
  press("Import");
}

const equipment = () => screen.findByRole("list", { name: "Equipped gear" });
const slotButtons = (list: HTMLElement) => within(list).queryAllByRole("button");

async function importSample() {
  importCode(SAMPLE_CODE);
  return equipment();
}

describe("My character", () => {
  it("imports the sample and shows the character and its 13 equipped items", async () => {
    show();

    const list = await importSample();

    expect(slotButtons(list)).toHaveLength(13);
    const card = screen.getByRole("region", { name: "My character" });
    for (const text of [
      "Shadow",
      "Assassin",
      "25",
      "Conquerors of Wraeclast",
      "Pestilent Volley",
    ]) {
      expect(within(card).getByText(text)).toBeInTheDocument();
    }
    expect(within(card).getByText("Passive nodes").nextElementSibling).toHaveTextContent(/^\d+$/);
    expect(within(card).getByText(/^Imported on /)).toBeInTheDocument();
    expect(card).not.toHaveTextContent(/null|undefined/);
  });

  it("puts each item in its slot, in its rarity colour, and shows empty slots", async () => {
    show();
    const list = await importSample();

    expect(within(list).getByRole("button", { name: "Helmet: Pain Veil" })).toHaveClass(
      "slot",
      "text-rarity-rare",
    );
    for (const name of [
      "Charm 1: Ngamahu's Chosen",
      "Flask 1: Grand Life Flask of the Medic",
      "Flask 2: Dense Giant Mana Flask of the Medic",
    ]) {
      expect(within(list).getByRole("button", { name })).toBeInTheDocument();
    }
    for (const slot of ["Charm 2", "Charm 3"]) {
      expect(within(list).getByText(`${slot}: empty`)).toBeInTheDocument();
    }
  });

  it("keeps the flasks and charms together in the row beneath", async () => {
    show();
    const list = await importSample();

    const cells = ["Flask 1: Grand", "Charm 1: Ngamahu", "Flask 2: Dense"].map((name) =>
      within(list)
        .getByRole("button", { name: new RegExp(`^${name}`) })
        .closest("li"),
    );
    cells.push(within(list).getByText("Charm 2: empty").closest("li"));
    const helmet = within(list)
      .getByRole("button", { name: /^Helmet/ })
      .closest("li");
    const top = (cell: HTMLElement | null) => parseFloat(cell?.style.top ?? "");
    for (const cell of cells) expect(top(cell)).toBeGreaterThan(top(helmet) + 70);
  });

  it("shows the item tooltip on hover and on keyboard focus, and hides it with Escape", async () => {
    show();
    const list = await importSample();
    const helmet = within(list).getByRole("button", { name: "Helmet: Pain Veil" });

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.pointerEnter(helmet.parentElement!);
    expect(screen.getByRole("tooltip")).toHaveTextContent("Guarded Helm");
    expect(screen.getByRole("tooltip")).not.toHaveTextContent(/null|undefined|Str|Dex\b/);
    expect(helmet).toHaveAccessibleDescription(/Guarded Helm/);
    fireEvent.pointerLeave(helmet.parentElement!);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    fireEvent.focus(helmet);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.keyDown(helmet, { key: "Escape" });
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    fireEvent.click(helmet);
    expect(screen.getByRole("tooltip")).toBeInTheDocument();
    fireEvent.blur(helmet);
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("closes a hover tooltip with Escape, though nothing has focus", async () => {
    show();
    const list = await importSample();
    fireEvent.pointerEnter(
      within(list).getByRole("button", { name: "Helmet: Pain Veil" }).parentElement!,
    );

    fireEvent.keyDown(document.body, { key: "Escape" });

    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it.each([
    ["", "Paste a PoB2 code first."],
    ["hello!", "That is not a PoB2 code."],
    ["AAAAAAAA", "That is not a PoB2 code."],
    [encodePob("<PathOfBuilding/>"), "That is not a PoB2 code."],
    [
      encodePob('<PathOfBuilding2><Build level="1" className="Witch"/></PathOfBuilding2>'),
      "This code has no gear. In PoB2, import your character first, then generate the code again.",
    ],
  ])("explains what is wrong with %j", async (code, message) => {
    show();

    importCode(code);

    expect(await screen.findByRole("alert")).toHaveTextContent(message);
    expect(screen.queryByRole("list", { name: "Equipped gear" })).not.toBeInTheDocument();
  });

  it("keeps the character for the next visit, without keeping the code", async () => {
    const { unmount } = show();
    await importSample();
    expect(Object.values({ ...localStorage }).join()).not.toContain(SAMPLE_CODE.slice(0, 80));
    unmount();

    show();

    expect(slotButtons(await equipment())).toHaveLength(13);
  });

  it("replaces the character, or keeps it when replacing is cancelled", async () => {
    show();
    await importSample();

    press("Replace");
    press("Cancel");
    expect(slotButtons(await equipment())).toHaveLength(13);

    press("Replace");
    importCode(
      encodePob('<PathOfBuilding2><Build level="9" className="Witch"/></PathOfBuilding2>'),
    );
    expect(await screen.findByText("Witch")).toBeInTheDocument();
    expect(slotButtons(await equipment())).toHaveLength(0);
  });

  it("removes the character", async () => {
    const { unmount } = show();
    await importSample();

    press("Remove");

    expect(box()).toHaveValue("");
    unmount();
    show();
    expect(box()).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it.each([
    "not json",
    '{"xml":5}',
    '{"xml":"<Other/>","importedAt":"2026-01-01"}',
    "null",
    '{"xml":"<PathOfBuilding2/>","importedAt":"x"}',
  ])("starts empty when storage holds %j", (stored) => {
    localStorage.setItem("poe2-character", stored);

    show();

    expect(box()).toBeInTheDocument();
  });

  it("still works when storage fails", async () => {
    for (const method of ["getItem", "setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error("blocked");
      });
    }
    show();

    expect(slotButtons(await importSample())).toHaveLength(13);
    press("Remove");
    expect(box()).toBeInTheDocument();
  });

  it("cannot send the code anywhere: the box is not submitted or spell-checked", () => {
    show();

    // A named field would go into the address if the form were submitted before the script runs.
    expect(box()).not.toHaveAttribute("name");
    expect(box()).toHaveAttribute("spellcheck", "false");
    expect(box()).toHaveAttribute("autocomplete", "off");
  });
});
