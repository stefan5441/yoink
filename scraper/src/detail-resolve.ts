// Detail stage steps 9 and 11 (design.md): where a job's ad text comes from,
// and turning the LLM's classification into the stored fields.

import type { AdSource } from "./detail-fixture.js";
import {
  groupForCategory,
  isInSlovenia,
  normalizePlaces,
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

export type LlmLocation = { cities: string[]; countries: string[] };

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
  cities: string[];
  countries: string[];
  locationInferred: boolean;
  inSlovenia: boolean;
  summary: string | null;
};

/** True when the location names a country or region (a region may sit among the cities). */
const hasCountries = (l: LlmLocation | null): l is LlmLocation =>
  !!l && normalizePlaces(l.cities, l.countries).countries.length > 0;

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/;
const PHONE_RE = /\+?\d[\d\s/().-]{6,}\d/;
export const MAX_SUMMARY_WORDS = 15;

const HTML_TAG_RE = /<\/?[a-z][^>]*>/gi;
const HTML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };

/** Plain text from an LLM summary that sometimes contains HTML (e.g. "</br>"). */
function stripHtml(s: string): string {
  return s.replace(HTML_TAG_RE, " ").replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, e: string) => HTML_ENTITIES[e]);
}

/** Our own one-liner: plain text, never contact details; over 15 words only warns. */
export function checkSummary(summary: string): { summary: string | null; warning?: string } {
  const s = stripHtml(summary).replace(/\s+/g, " ").trim();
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
    picked ? { cities: picked.cities, countries: picked.countries, locationInferred: false } : { cities: [], countries: [], locationInferred: true },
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
