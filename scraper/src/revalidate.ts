// After each run: tell the site that jobs changed (web/src/app/api/revalidate).
// A failure here only warns; it never fails the scrape.

import { USER_AGENT } from "./config.js";

const TIMEOUT_MS = 15_000;

type Env = { SITE_URL?: string; REVALIDATE_TOKEN?: string };

/** POSTs SITE_URL/api/revalidate. Returns a warning, or null on success. Never throws. */
export async function revalidateSite(env: Env, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const site = env.SITE_URL?.trim();
  const token = env.REVALIDATE_TOKEN?.trim();
  if (!site || !token) return "revalidate skipped: SITE_URL or REVALIDATE_TOKEN is not set";
  const url = `${site.replace(/\/+$/, "")}/api/revalidate`;
  try {
    const res = await fetchFn(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return `revalidate failed: ${url} returned HTTP ${res.status}`;
    return null;
  } catch (err) {
    return `revalidate failed: ${url}: ${err instanceof Error ? err.message : String(err)}`;
  }
}
