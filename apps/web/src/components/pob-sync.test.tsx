import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeSocket, open, receive } from "@/test/fake-helper";
import { SAMPLE_XML } from "@/test/pob";
import { Providers } from "@/test/providers";
import { MyCharacter } from "./my-character";

beforeEach(() => {
  localStorage.clear();
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
});

afterEach(() => vi.unstubAllGlobals());

const show = () => render(<MyCharacter />, { wrapper: Providers });
const sendBuild = (xml: string, name = "DupeJr", savedAt = "2026-12-20T13:09:00.000Z") => {
  open();
  receive(JSON.stringify({ type: "build", name, savedAt, xml }));
};
const card = () => screen.getByRole("region", { name: "My character" });

describe("PoB2 sync", () => {
  it("shows a build the helper sends, and where it came from", async () => {
    show();
    sendBuild(SAMPLE_XML);

    expect(await screen.findByRole("list", { name: "Equipped gear" })).toBeInTheDocument();
    expect(within(card()).getByText(/Synced from PoB2: DupeJr/)).toBeInTheDocument();
    expect(within(card()).getByText("Assassin")).toBeInTheDocument();
  });

  it("keeps the synced build for the next visit", async () => {
    const first = show();
    sendBuild(SAMPLE_XML);
    await screen.findByRole("list", { name: "Equipped gear" });
    first.unmount();
    FakeSocket.instances = [];

    show();

    expect(await screen.findByText(/Synced from PoB2: DupeJr/)).toBeInTheDocument();
  });

  it("replaces the character when a newer build arrives", async () => {
    show();
    sendBuild(SAMPLE_XML);
    await screen.findByRole("list", { name: "Equipped gear" });

    receive(
      JSON.stringify({
        type: "build",
        name: "Second",
        savedAt: "2026-12-20T14:00:00.000Z",
        xml: SAMPLE_XML,
      }),
    );

    expect(await screen.findByText(/Synced from PoB2: Second/)).toBeInTheDocument();
  });

  it("does not bring back a character the user removed when the same build is sent again", async () => {
    show();
    sendBuild(SAMPLE_XML);
    await screen.findByRole("list", { name: "Equipped gear" });
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(screen.getByRole("textbox", { name: "PoB2 code" })).toBeInTheDocument();

    receive(
      JSON.stringify({
        type: "build",
        name: "DupeJr",
        savedAt: "2026-12-20T13:09:00.000Z",
        xml: SAMPLE_XML,
      }),
    );

    await act(async () => {});
    expect(screen.getByRole("textbox", { name: "PoB2 code" })).toBeInTheDocument();
  });

  it("takes a build saved again after the user removed the old one", async () => {
    show();
    sendBuild(SAMPLE_XML);
    await screen.findByRole("list", { name: "Equipped gear" });
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));

    receive(
      JSON.stringify({
        type: "build",
        name: "DupeJr",
        savedAt: "2026-12-20T15:00:00.000Z",
        xml: SAMPLE_XML,
      }),
    );

    expect(await screen.findByText(/Synced from PoB2: DupeJr/)).toBeInTheDocument();
  });

  it("ignores a build that is not a character, and keeps the current one", async () => {
    show();
    sendBuild(SAMPLE_XML);
    await screen.findByRole("list", { name: "Equipped gear" });

    receive(
      JSON.stringify({
        type: "build",
        name: "Broken",
        savedAt: "2026-12-20T16:00:00.000Z",
        xml: "<PathOfBuilding2><Build",
      }),
    );

    await act(async () => {});
    expect(screen.getByText(/Synced from PoB2: DupeJr/)).toBeInTheDocument();
  });

  it("ignores build messages with the wrong shape", async () => {
    show();
    open();
    for (const message of [
      { type: "build", name: 5, savedAt: "2026-12-20T13:09:00.000Z", xml: SAMPLE_XML },
      { type: "build", name: "A", savedAt: "not a date", xml: SAMPLE_XML },
      { type: "build", name: "A", savedAt: "2026-12-20T13:09:00.000Z" },
    ]) {
      receive(JSON.stringify(message));
    }

    await act(async () => {});
    expect(screen.getByRole("textbox", { name: "PoB2 code" })).toBeInTheDocument();
  });

  it("keeps a character imported from a code labelled as imported", async () => {
    localStorage.setItem(
      "poe2-character",
      JSON.stringify({ xml: SAMPLE_XML, importedAt: "2026-12-20T12:00:00Z" }),
    );
    show();

    expect(await screen.findByText(/^Imported on /)).toBeInTheDocument();
    expect(screen.queryByText(/Synced from PoB2/)).not.toBeInTheDocument();
  });
});

describe("PoB2 sync when storage is full", () => {
  it("does not keep an older character or block the build from being tried again", async () => {
    localStorage.setItem(
      "poe2-character",
      JSON.stringify({ xml: SAMPLE_XML, importedAt: "2026-12-20T12:00:00Z" }),
    );
    const realSet = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
      this: Storage,
      key: string,
      value: string,
    ) {
      if (key === "poe2-character") throw new Error("quota");
      return realSet.call(this, key, value);
    });
    show();
    sendBuild(SAMPLE_XML);
    await screen.findByText(/Synced from PoB2: DupeJr/);

    expect(localStorage.getItem("poe2-character")).toBeNull();
    expect(localStorage.getItem("poe2-synced-build")).toBeNull();
    spy.mockRestore();
  });
});
