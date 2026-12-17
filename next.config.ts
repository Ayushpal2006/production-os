import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
