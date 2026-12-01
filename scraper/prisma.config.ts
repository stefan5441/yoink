// Prisma CLI config. The schema and migrations live at the repo root (shared with /web).
import path from "node:path";
import { defineConfig, env } from "prisma/config";

try {
  process.loadEnvFile(path.join(import.meta.dirname, "..", ".env"));
} catch {
  // No .env file: rely on the real environment (e.g. CI secrets).
}

export default defineConfig({
  schema: "../prisma/schema.prisma",
  migrations: { path: "../prisma/migrations" },
  datasource: { url: env("DATABASE_URL") },
});
