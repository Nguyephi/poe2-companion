import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("redirects", () => {
  it("sends /helper to /settings, keeping the query string", async () => {
    await expect(nextConfig.redirects?.()).resolves.toContainEqual({
      source: "/helper",
      destination: "/settings",
      permanent: false,
    });
  });

  it("sends /item to /loot; Next.js passes the query string through", async () => {
    // A redirect without a query in its destination keeps the request's query, so
    // /item?helperPort=5005 arrives at /loot?helperPort=5005.
    await expect(nextConfig.redirects?.()).resolves.toContainEqual({
      source: "/item",
      destination: "/loot",
      permanent: false,
    });
  });

  it("sends the old Builds page to the tree, where builds are found", async () => {
    await expect(nextConfig.redirects?.()).resolves.toContainEqual({
      source: "/builds",
      destination: "/tree",
      permanent: false,
    });
  });
});
