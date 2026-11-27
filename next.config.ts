import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Off: the API routes need `runtime = "nodejs"` and `dynamic = "force-dynamic"`, which cacheComponents rejects.
  cacheComponents: false,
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
