import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old addresses. The query string is passed through, so /item?helperPort=5005 keeps working.
  redirects: async () => [
    { source: "/item", destination: "/loot", permanent: false },
    { source: "/helper", destination: "/settings", permanent: false },
  ],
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
