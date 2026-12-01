// List stage step 6 (design.md): validate the jobs the LLM found on a list page.

import { normalizeTitle, resolveJobUrl } from "./taxonomy.js";

export type FoundJob = { title: string; url: string | null; listedLocation: string | null };
export type ListedJob = { title: string; url: string; listedLocation: string | null };

/**
 * Trims fields, resolves each URL against the careers page (off-site URLs fall
 * back to the careers page, see resolveJobUrl) and drops exact duplicates
 * (same title, location and URL). Same title with a different location or URL
 * is a separate opening.
 */
export function validateListJobs(
  found: readonly FoundJob[],
  pageLinks: readonly string[],
  careersUrl: string,
): { jobs: ListedJob[]; warnings: string[] } {
  const warnings: string[] = [];
  const linked = new Set(pageLinks);
  const seen = new Set<string>();
  const jobs: ListedJob[] = [];
  for (const job of found) {
    const title = job.title.replace(/\s+/g, " ").trim();
    if (!title) {
      warnings.push("dropped a job with an empty title");
      continue;
    }
    const listedLocation = job.listedLocation?.replace(/\s+/g, " ").trim() || null;
    const resolved = resolveJobUrl(job.url, pageLinks, careersUrl);
    if (resolved.warning) warnings.push(`${title}: ${resolved.warning}`);
    else if (resolved.url !== careersUrl && !linked.has(resolved.url)) {
      warnings.push(`${title}: url is not one of the page's links: ${resolved.url}`);
    }
    const key = `${normalizeTitle(title)}|${(listedLocation ?? "").toLowerCase()}|${resolved.url}`;
    if (seen.has(key)) {
      warnings.push(`dropped duplicate: ${title}${listedLocation ? ` (${listedLocation})` : ""}`);
      continue;
    }
    seen.add(key);
    jobs.push({ title, url: resolved.url, listedLocation });
  }
  return { jobs, warnings };
}
