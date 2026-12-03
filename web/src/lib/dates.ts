// Calendar-day logic for the job list. Days are counted in Slovenian time.

const TIME_ZONE = "Europe/Ljubljana";
const DAY_MS = 24 * 60 * 60 * 1000;

const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const longDate = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** Days since the epoch of the calendar date `d` falls on in Ljubljana. */
function dayNumber(d: Date): number {
  const [y, m, day] = ymd.format(d).split("-").map(Number);
  return Date.UTC(y, m - 1, day) / DAY_MS;
}

/** Whole calendar days between `then` and `now` in Ljubljana (never negative). */
export function daysAgo(then: Date, now: Date): number {
  return Math.max(0, dayNumber(now) - dayNumber(then));
}

export function firstSeenLabel(then: Date, now: Date): string {
  const n = daysAgo(then, now);
  if (n === 0) return "first seen today";
  if (n === 1) return "first seen yesterday";
  return `first seen ${n} days ago`;
}

export function formatDate(d: Date): string {
  return longDate.format(d);
}

export type DateBucket = "today" | "week" | "older";

export const DATE_BUCKET_LABELS: Record<DateBucket, string> = {
  today: "Today",
  week: "This week",
  older: "Older",
};

/** Today = today's date; This week = 1–6 days ago; Older = the rest. */
export function dateBucket(then: Date, now: Date): DateBucket {
  const n = daysAgo(then, now);
  if (n === 0) return "today";
  if (n <= 6) return "week";
  return "older";
}

/** Splits jobs (already sorted newest first) into non-empty Today / This week / Older sections. */
export function groupByDate<T extends { firstSeenAt: Date }>(
  jobs: readonly T[],
  now: Date,
): { bucket: DateBucket; label: string; jobs: T[] }[] {
  const buckets: Record<DateBucket, T[]> = { today: [], week: [], older: [] };
  for (const job of jobs) buckets[dateBucket(job.firstSeenAt, now)].push(job);
  return (["today", "week", "older"] as const)
    .filter((b) => buckets[b].length > 0)
    .map((b) => ({ bucket: b, label: DATE_BUCKET_LABELS[b], jobs: buckets[b] }));
}

const timeOfDay = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const shortDate = new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "numeric", month: "short" });

/** When the scraper last ran, in Ljubljana time: "today 05:12", "yesterday 05:12", "1 Dec 05:12". */
export function lastRunLabel(then: Date, now: Date): string {
  const n = daysAgo(then, now);
  const day = n === 0 ? "today" : n === 1 ? "yesterday" : shortDate.format(then);
  return `${day} ${timeOfDay.format(then)}`;
}

/** When a company's careers page was last read successfully: "checked today", "checked 3 days ago", … */
export function checkedLabel(then: Date | null, now: Date): string {
  if (!then) return "not checked yet";
  const n = daysAgo(then, now);
  if (n === 0) return "checked today";
  if (n === 1) return "checked yesterday";
  return `checked ${n} days ago`;
}
