import path from "node:path";
import type { NextConfig } from "next";

// DATABASE_URL and REVALIDATE_TOKEN live in the repo-root .env, shared with the scraper.
try {
  process.loadEnvFile(path.join(import.meta.dirname, "..", ".env"));
} catch {
  // No .env file: rely on the real environment (e.g. Netlify env vars).
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The job taxonomy is shared with the scraper as TypeScript source.
  transpilePackages: ["@yoink/scraper"],
  // The scraper's User-Agent points to /bot.
  async redirects() {
    return [
      { source: "/bot", destination: "/about#bot", permanent: false },
      // The jobs list used to live at /. Old shared filter links (any filter param) go to /jobs; the query carries over.
      ...["groups", "cat", "level", "mode", "city"].map((key) => ({
        source: "/",
        has: [{ type: "query" as const, key }],
        destination: "/jobs",
        permanent: true,
      })),
    ];
  },
  // Umami Cloud analytics, proxied through our domain (script at /stats/script.js, events at /stats/api/send).
  async rewrites() {
    return [{ source: "/stats/:path*", destination: "https://cloud.umami.is/:path*" }];
  },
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
