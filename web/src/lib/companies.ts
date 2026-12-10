// What each company is hiring for, at a glance, for the Companies list. Pure, so it's unit-tested.
import { CATEGORY_IDS } from "@yoink/scraper/taxonomy";
import { daysAgo } from "./dates";
import type { ListedJob } from "./job";

const TOP_CATEGORIES = 3;
const TOP_CITIES = 2;

export type CompanyProfile = {
  /** First seen in the last 7 calendar days (today included), the same span as on the home page. */
  newThisWeek: number;
  /** Category ids, most jobs first (taxonomy order on ties), at most 3. */
  topCategories: string[];
  /** Distinct categories beyond `topCategories`. */
  moreCategories: number;
  /** Cities as written, most jobs first (first seen order on ties), at most 2. */
  cities: string[];
  /** Distinct cities beyond `cities`. */
  moreCities: number;
  /** Any job is fully remote. */
  remote: boolean;
};

/** A profile per company slug; companies without visible jobs aren't in the map. */
export function companyProfiles(jobs: readonly ListedJob[], now: Date): Map<string, CompanyProfile> {
  const acc = new Map<string, { newThisWeek: number; categories: Map<string, number>; cities: Map<string, number>; remote: boolean }>();
  for (const job of jobs) {
    let a = acc.get(job.companySlug);
    if (!a) acc.set(job.companySlug, (a = { newThisWeek: 0, categories: new Map(), cities: new Map(), remote: false }));
    if (daysAgo(job.firstSeenAt, now) <= 6) a.newThisWeek++;
    if (job.category) a.categories.set(job.category, (a.categories.get(job.category) ?? 0) + 1);
    for (const city of new Set(job.cities)) a.cities.set(city, (a.cities.get(city) ?? 0) + 1);
    if (job.workMode === "remote") a.remote = true;
  }

  const taxonomyIndex = (c: string) => {
    const i = (CATEGORY_IDS as readonly string[]).indexOf(c);
    return i < 0 ? Infinity : i;
  };

  const profiles = new Map<string, CompanyProfile>();
  for (const [slug, a] of acc) {
    const categories = [...a.categories]
      .toSorted(([ca, na], [cb, nb]) => nb - na || taxonomyIndex(ca) - taxonomyIndex(cb))
      .map(([c]) => c);
    // Map keeps insertion order, and the sort is stable, so ties keep first seen order.
    const cities = [...a.cities].toSorted(([, na], [, nb]) => nb - na).map(([c]) => c);
    profiles.set(slug, {
      newThisWeek: a.newThisWeek,
      topCategories: categories.slice(0, TOP_CATEGORIES),
      moreCategories: Math.max(0, categories.length - TOP_CATEGORIES),
      cities: cities.slice(0, TOP_CITIES),
      moreCities: Math.max(0, cities.length - TOP_CITIES),
      remote: a.remote,
    });
  }
  return profiles;
}
