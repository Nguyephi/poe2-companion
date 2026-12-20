import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./site-footer";

describe("SiteFooter", () => {
  it("shows the non-affiliation notice in the page footer", () => {
    render(<SiteFooter />);

    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      "POE2 Companion is a fan project and is not affiliated with or endorsed by Grinding Gear Games. " +
        "Path of Exile is a trademark of Grinding Gear Games.",
    );
  });
});
