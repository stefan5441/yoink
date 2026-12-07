// Numbers for the home page, from the same visible jobs the Jobs page lists. Pure, so it's unit-tested.
import { GROUPS, type Group } from "@yoink/scraper/taxonomy";
import { daysAgo } from "./dates";
import type { ListedJob } from "./job";

export type AreaCount = { group: Group; count: number };

export type HomeStats = {
  openJobs: number;
  /** First seen in the last 7 calendar days (today included), the same span as Today + This week on /jobs. */
  newThisWeek: number;
  /** Every area, most jobs first (taxonomy order on ties). Jobs without an area aren't counted. */
  areas: AreaCount[];
};

export function homeStats(jobs: readonly ListedJob[], now: Date): HomeStats {
  const byGroup = new Map<string, number>();
  let newThisWeek = 0;
  for (const job of jobs) {
    if (daysAgo(job.firstSeenAt, now) <= 6) newThisWeek++;
    if (job.group) byGroup.set(job.group, (byGroup.get(job.group) ?? 0) + 1);
  }
  const areas = GROUPS.map((group) => ({ group, count: byGroup.get(group) ?? 0 })).toSorted(
    (a, b) => b.count - a.count,
  );
  return { openJobs: jobs.length, newThisWeek, areas };
}
