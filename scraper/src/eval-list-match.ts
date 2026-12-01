// Pure comparison for pnpm eval:list: pairs hand-labeled jobs with the jobs
// the list stage found.

import { normalizeTitle } from "./taxonomy.js";

export const TODO = "TODO";

export type ExpectedListJob = {
  title: string;
  url: string | null; // "TODO" = not labeled yet, skipped when scoring
  listedLocation: string | null; // "TODO" = not labeled yet
};
export type FoundListJob = { title: string; url: string; listedLocation: string | null };

/** Lowercase host without www., no trailing slash; path, query and fragment kept. */
export function normUrl(u: string | null | undefined): string {
  if (!u) return "";
  try {
    const url = new URL(u.trim());
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return `${host}${url.pathname.replace(/\/+$/, "")}${url.search}${url.hash}`;
  } catch {
    return u.trim();
  }
}

export function normLocation(l: string | null | undefined): string {
  return (l ?? "").replace(/\s+/g, " ").trim().toLowerCase();
}

export type ListMatch = {
  pairs: [ExpectedListJob, FoundListJob][];
  missing: ExpectedListJob[];
  extra: FoundListJob[];
};

/**
 * Pairs jobs with the same normalized title. When a title appears more than
 * once, pairs with the same URL go first, then the same location, then the rest.
 */
export function matchListJobs(expected: readonly ExpectedListJob[], found: readonly FoundListJob[]): ListMatch {
  const used = new Set<number>();
  const pairs: [ExpectedListJob, FoundListJob][] = [];
  let pending = [...expected];
  const passes: ((e: ExpectedListJob, f: FoundListJob) => boolean)[] = [
    (e, f) => e.url !== TODO && normUrl(e.url) === normUrl(f.url),
    (e, f) => e.listedLocation !== TODO && normLocation(e.listedLocation) === normLocation(f.listedLocation),
    () => true,
  ];
  for (const same of passes) {
    const rest: ExpectedListJob[] = [];
    for (const e of pending) {
      const i = found.findIndex(
        (f, idx) => !used.has(idx) && normalizeTitle(f.title) === normalizeTitle(e.title) && same(e, f),
      );
      if (i >= 0) {
        used.add(i);
        pairs.push([e, found[i]]);
      } else rest.push(e);
    }
    pending = rest;
  }
  return { pairs, missing: pending, extra: found.filter((_, idx) => !used.has(idx)) };
}
