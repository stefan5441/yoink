// Cursor pagination over the job list (sorted firstSeenAt desc, id desc), for infinite scroll on /jobs.
// Pure functions: the server slices the cached, filtered list; nothing here touches the database.
import { dateBucket, type DateBucket } from "./dates";

export const PAGE_SIZE = 24;

type Sortable = { id: number; firstSeenAt: Date };

/** The last loaded job's sort key, as an opaque "<epochMs>_<id>" string. */
export function encodeCursor(job: Sortable): string {
  return `${job.firstSeenAt.getTime()}_${job.id}`;
}

export function decodeCursor(cursor: string): { firstSeenAt: number; id: number } | null {
  const match = /^(\d{1,15})_(\d{1,10})$/.exec(cursor);
  if (!match) return null;
  return { firstSeenAt: Number(match[1]), id: Number(match[2]) };
}

/**
 * The next `size` jobs after `cursor` (null = the first page). Keyset, not position: the first job strictly
 * older than the cursor by (firstSeenAt, id), so a job that disappears mid-scroll causes no gaps or repeats.
 */
export function pageAfter<T extends Sortable>(
  jobs: readonly T[],
  cursor: string | null,
  size = PAGE_SIZE,
): { jobs: T[]; nextCursor: string | null } {
  let start = 0;
  if (cursor !== null) {
    const key = decodeCursor(cursor);
    if (!key) return { jobs: [], nextCursor: null };
    start = jobs.findIndex((j) => {
      const t = j.firstSeenAt.getTime();
      return t < key.firstSeenAt || (t === key.firstSeenAt && j.id < key.id);
    });
    if (start === -1) return { jobs: [], nextCursor: null };
  }
  const page = jobs.slice(start, start + size);
  const hasMore = start + size < jobs.length;
  return { jobs: page, nextCursor: hasMore && page.length ? encodeCursor(page[page.length - 1]) : null };
}

/** How many jobs fall in Today / This week / Older, for section headers that show totals before all are loaded. */
export function sectionTotals(jobs: readonly { firstSeenAt: Date }[], now: Date): Record<DateBucket, number> {
  const totals: Record<DateBucket, number> = { today: 0, week: 0, older: 0 };
  for (const job of jobs) totals[dateBucket(job.firstSeenAt, now)]++;
  return totals;
}
