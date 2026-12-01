// Shared paths, companies.yaml loading and environment setup.

import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml } from "yaml";

export const SCRAPER_DIR = path.resolve(import.meta.dirname, "..");
export const REPO_DIR = path.resolve(SCRAPER_DIR, "..");
// Scratch output of scrape runs, overwritten on every fetch and gitignored.
export const FIXTURES_DIR = path.join(SCRAPER_DIR, "fixtures");

export const USER_AGENT = "JobBot/1.0 (+https://yoink.netlify.app/bot)";

export const log = (...args: unknown[]) => console.error(...args);

/** Default for companies.yaml maxPages: list pages or "Load more" batches read per careers page. */
export const DEFAULT_MAX_PAGES = 20;

export type Company = { slug: string; name: string; careersUrl: string; enabled: boolean; maxPages: number };

export async function loadCompanies(): Promise<Company[]> {
  const raw = await readFile(path.join(SCRAPER_DIR, "companies.yaml"), "utf8");
  const list = parseYaml(raw) as (Omit<Company, "maxPages"> & { maxPages?: unknown })[];
  if (!Array.isArray(list)) throw new Error("companies.yaml must be a list");
  return list.map((c) => {
    const maxPages = c.maxPages ?? DEFAULT_MAX_PAGES;
    if (!Number.isInteger(maxPages) || (maxPages as number) < 1) {
      throw new Error(`companies.yaml: ${c.slug}: maxPages must be a whole number of at least 1`);
    }
    return { ...c, maxPages: maxPages as number };
  });
}

/** Looks up slugs in companies.yaml; exits with a usage error on unknown ones. */
export async function companiesBySlug(slugs: string[]): Promise<Company[]> {
  const bySlug = new Map((await loadCompanies()).map((c) => [c.slug, c]));
  const unknown = slugs.filter((s) => !bySlug.has(s));
  if (unknown.length) {
    log(`unknown slug(s): ${unknown.join(", ")}`);
    process.exit(2);
  }
  return slugs.map((s) => bySlug.get(s)!);
}

export function loadEnv() {
  try {
    process.loadEnvFile(path.join(REPO_DIR, ".env"));
  } catch {
    // No .env file: rely on the real environment (e.g. CI secrets).
  }
}

export function listFixturePath(slug: string) {
  return path.join(FIXTURES_DIR, "list", `${slug}.txt`);
}
