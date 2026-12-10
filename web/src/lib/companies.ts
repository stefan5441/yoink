// "New this week" per company, for the Companies list. Pure, so it's unit-tested.
import { daysAgo } from "./dates";
import type { ListedJob } from "./job";

/**
 * Jobs first seen in the last 7 calendar days (today included), the same span as on the home page,
 * per company slug. Companies with none aren't in the map.
 */
export function newThisWeekByCompany(jobs: readonly ListedJob[], now: Date): Map<string, number> {
  const counts = new Map<string, number>();
  for (const job of jobs)
    if (daysAgo(job.firstSeenAt, now) <= 6) counts.set(job.companySlug, (counts.get(job.companySlug) ?? 0) + 1);
  return counts;
}
