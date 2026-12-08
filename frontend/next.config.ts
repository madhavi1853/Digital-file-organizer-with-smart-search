import type { NextConfig } from "next";

const configuredApiOrigin = process.env.API_ORIGIN?.trim();
if (process.env.NODE_ENV === "production" && !configuredApiOrigin) {
  throw new Error("API_ORIGIN must be set to the backend origin for production builds.");
}
const apiOrigin = (configuredApiOrigin || "http://127.0.0.1:4000").replace(/\/$/, "");
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }];
  },
};

export default nextConfig;
