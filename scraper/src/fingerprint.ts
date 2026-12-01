// Job identity (design.md, "Job identity (fingerprint)"): a hash of the
// company, the normalized title, the listed location and the normalized URL,
// the URL only when it is job-specific.

import { createHash } from "node:crypto";
import { normalizeTitle } from "./taxonomy.js";

const TRACKING_PARAM = /^(utm_.*|gclid|fbclid)$/i;

/**
 * Lowercases the host, drops "www.", the scheme, a trailing slash and tracking
 * parameters (utm_*, gclid, fbclid). Keeps the path, other query parameters
 * and the fragment (e.g. "#op-123"). Unparseable input is only trimmed.
 */
export function normalizeUrl(url: string): string {
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return url.trim();
  }
  for (const key of [...u.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) u.searchParams.delete(key);
  }
  const host = u.host.toLowerCase().replace(/^www\./, "");
  const path = u.pathname.replace(/\/+$/, "");
  return `${host}${path}${u.search}${u.hash}`;
}

/**
 * The listed location as part of a job's identity. design.md asks for "the
 * city from listedLocation"; the whole location text is used, normalized,
 * since a city can't be reliably cut out of free text like
 * "Ljubljana • Barcelona, Spain".
 */
export function normalizeLocation(listedLocation: string | null | undefined): string {
  return (listedLocation ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/** Company-independent part of a job's identity: normalized title + listed location. */
export function jobKey(title: string, listedLocation: string | null | undefined): string {
  return `${normalizeTitle(title)}\n${normalizeLocation(listedLocation)}`;
}

export type FingerprintInput = { title: string; url: string; listedLocation: string | null };

/**
 * Fingerprints for one list run's jobs, in the same order. A URL counts only
 * when it is job-specific: not the careers page itself and not shared with
 * another job on the same page.
 */
export function fingerprintJobs(slug: string, careersUrl: string, jobs: readonly FingerprintInput[]): string[] {
  const careers = normalizeUrl(careersUrl);
  const urls = jobs.map((j) => normalizeUrl(j.url));
  const counts = new Map<string, number>();
  for (const u of urls) counts.set(u, (counts.get(u) ?? 0) + 1);
  return jobs.map((job, i) => {
    const url = urls[i];
    const specific = url !== careers && counts.get(url) === 1;
    const input = [slug, jobKey(job.title, job.listedLocation), specific ? url : ""].join("\n");
    return createHash("sha256").update(input).digest("hex").slice(0, 32);
  });
}
