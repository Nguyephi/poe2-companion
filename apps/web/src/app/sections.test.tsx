import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HelperProvider } from "@/components/helper-provider";
import { FakeSocket, open, socket } from "@/test/fake-helper";
import BuildsPage from "./builds/page";
import HelperPage from "./helper/page";
import SettingsPage from "./settings/page";
import TreePage from "./tree/page";

describe.each([
  ["Builds", BuildsPage],
  ["Passive tree", TreePage],
  ["Settings", SettingsPage],
])("%s page", (name, Page) => {
  it("is marked as coming soon", () => {
    render(<Page />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(name);
    expect(screen.getByText(/coming soon/i)).toBeInTheDocument();
  });
});

describe("Helper page", () => {
  beforeEach(() => {
    sessionStorage.clear();
    FakeSocket.instances = [];
    vi.stubGlobal("WebSocket", FakeSocket);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the live connection status, the default hotkey and how to run the helper", () => {
    const { container } = render(<HelperPage />, { wrapper: HelperProvider });

    expect(socket().url).toBe("ws://127.0.0.1:47321");
    expect(screen.getByRole("status")).toHaveTextContent("Helper not running");
    open();
    expect(screen.getByRole("status")).toHaveTextContent("Helper connected");
    expect(container.querySelector("kbd")).toHaveTextContent("Ctrl+D");
    expect(screen.getByText("pnpm helper:dev")).toBeInTheDocument();
  });
});
