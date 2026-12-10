"use server";

import { applyFilters, parseFilters } from "@/lib/filters";
import type { ListedJob } from "@/lib/job";
import { getVisibleJobs } from "@/lib/jobs";
import { pageAfter } from "@/lib/pagination";

/**
 * The next page of /jobs for infinite scroll. Reads the same cached list as the page, so scrolling never
 * queries the database. Inputs come from the browser: the filters are re-parsed from the query string.
 */
export async function loadMoreJobs(query: unknown, cursor: unknown): Promise<{ jobs: ListedJob[]; nextCursor: string | null }> {
  if (typeof query !== "string" || typeof cursor !== "string" || query.length > 2000) return { jobs: [], nextCursor: null };
  const filters = parseFilters(Object.fromEntries(new URLSearchParams(query)));
  return pageAfter(applyFilters(await getVisibleJobs(), filters), cursor);
}
