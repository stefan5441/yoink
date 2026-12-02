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
    return [{ source: "/bot", destination: "/about#bot", permanent: false }];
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
