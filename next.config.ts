import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A page seen or loaded ahead in the last 30 seconds opens at once. Any save of your own clears it.
  experimental: { staleTimes: { dynamic: 30, static: 30 } },
  // Short ways to type the hiring page.
  redirects: async () => ["/hire", "/hiring/hire"].map((source) => ({ source, destination: "/hiring", permanent: false })),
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
