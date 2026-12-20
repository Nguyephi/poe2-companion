import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("redirects", () => {
  it("sends /item to /loot; Next.js passes the query string through", async () => {
    // A redirect without a query in its destination keeps the request's query, so
    // /item?helperPort=5005 arrives at /loot?helperPort=5005.
    await expect(nextConfig.redirects?.()).resolves.toEqual([
      { source: "/item", destination: "/loot", permanent: false },
    ]);
  });
});
