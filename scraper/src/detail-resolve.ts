// Detail stage steps 9 and 11 (design.md): where a job's ad text comes from,
// and turning the LLM's classification into the stored fields.

import type { AdSource } from "./detail-fixture.js";
import {
  groupForCategory,
  isInSlovenia,
  resolveLocation,
  type Category,
  type Group,
  type Seniority,
  type WorkMode,
} from "./taxonomy.js";

const pageKey = (u: URL) => `${u.origin}${u.pathname.replace(/\/+$/, "")}${u.search}`;

/**
 * "anchor" when the job URL is the careers page plus a #fragment (the ad is a
 * section of the list page), "pdf" for a .pdf path, "page" otherwise.
 */
export function adSource(url: string, careersUrl: string): AdSource {
  const u = new URL(url);
  if (u.hash.length > 1 && pageKey(u) === pageKey(new URL(careersUrl))) return "anchor";
  if (/\.pdf$/i.test(u.pathname)) return "pdf";
  return "page";
}

export type LlmLocation = { city: string | null; countries: string[] };

export type DetailClassification = {
  category: Category;
  seniority: Seniority;
  workMode: WorkMode;
  /** The job's own location as stated in the ad; null if the ad states none. */
  location: LlmLocation | null;
  /** listedLocation from the list page, parsed; null if there was none. */
  listedLocationParsed: LlmLocation | null;
  summary: string;
};

export type DetailResult = {
  group: Group;
  category: Category;
  seniority: Seniority;
  workMode: WorkMode;
  city: string | null;
  countries: string[];
  locationInferred: boolean;
  inSlovenia: boolean;
  summary: string | null;
};

const hasCountries = (l: LlmLocation | null): l is LlmLocation =>
  !!l && l.countries.some((c) => c.trim().length > 0);

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PHONE_RE = /\+?\d[\d\s/().-]{6,}\d/;
export const MAX_SUMMARY_WORDS = 15;

/** Our own one-liner: never contact details; over 15 words only warns. */
export function checkSummary(summary: string): { summary: string | null; warning?: string } {
  const s = summary.replace(/\s+/g, " ").trim();
  if (!s) return { summary: null, warning: "empty summary" };
  if (EMAIL_RE.test(s) || PHONE_RE.test(s)) return { summary: null, warning: "summary had contact details, dropped" };
  const words = s.split(" ").length;
  if (words > MAX_SUMMARY_WORDS) return { summary: s, warning: `summary has ${words} words (max ${MAX_SUMMARY_WORDS})` };
  return { summary: s };
}

/**
 * Derives the group from the category and resolves the location: the ad's
 * location wins, then the list page's listedLocation, then the inferred ["SI"].
 */
export function finalizeDetail(c: DetailClassification): { result: DetailResult; warnings: string[] } {
  const warnings: string[] = [];
  const picked = hasCountries(c.location) ? c.location : hasCountries(c.listedLocationParsed) ? c.listedLocationParsed : null;
  const loc = resolveLocation(
    picked ? { city: picked.city, countries: picked.countries, locationInferred: false } : { city: null, countries: [], locationInferred: true },
  );
  const summary = checkSummary(c.summary);
  if (summary.warning) warnings.push(summary.warning);
  return {
    result: {
      group: groupForCategory(c.category),
      category: c.category,
      seniority: c.seniority,
      workMode: c.workMode,
      ...loc,
      inSlovenia: isInSlovenia(loc.countries),
      summary: summary.summary,
    },
    warnings,
  };
}
