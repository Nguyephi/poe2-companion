import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Providers } from "@/test/providers";
import { FakeSocket, open, socket } from "@/test/fake-helper";
import SettingsPage from "./settings/page";

describe("Settings page", () => {
  beforeEach(() => {
    sessionStorage.clear();
    FakeSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeSocket);
  });
  afterEach(() => vi.unstubAllGlobals());

  const show = () => render(<SettingsPage />, { wrapper: Providers });
  const section = (name: string) => screen.getByRole("region", { name });

  it("has a Desktop helper section with the live status, how to run it and the notes", () => {
    show();
    const helper = within(section("Desktop helper"));

    expect(socket().url).toBe("ws://127.0.0.1:47321");
    expect(helper.getByRole("status")).toHaveTextContent("Helper not running");
    open();
    expect(helper.getByRole("status")).toHaveTextContent("Helper connected");
    expect(helper.getByRole("heading", { name: "Run it" })).toBeInTheDocument();
    expect(helper.getByText("pnpm helper:dev")).toBeInTheDocument();
    expect(section("Desktop helper").querySelector("kbd")).toHaveTextContent("F8");
    expect(helper.getByRole("heading", { name: "Good to know" })).toBeInTheDocument();
    expect(helper.getByText(/puts your clipboard back/)).toBeInTheDocument();
    expect(helper.getByRole("link", { name: "loot appraisal" })).toHaveAttribute("href", "/loot");
  });

  it("has an Account section that promises never to ask for a GGG password", () => {
    show();
    const account = section("Account");

    expect(account).toHaveTextContent(
      "Sign-in with a GGG account is coming once GGG reopens app registration.",
    );
    expect(account).toHaveTextContent("This site will never ask for your GGG password.");
    expect(account.querySelector("input, form")).toBeNull();
  });
});
