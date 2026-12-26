import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old addresses. The query string is passed through, so /item?helperPort=5005 keeps working.
  redirects: async () => [
    { source: "/item", destination: "/loot", permanent: false },
    { source: "/helper", destination: "/settings", permanent: false },
    { source: "/builds", destination: "/tree", permanent: false },
  ],
  // The default corner covers the tree's Undo button while developing.
  devIndicators: { position: "bottom-right" },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
