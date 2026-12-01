// Job lifecycle (design.md, "Job lifecycle" and list stage steps 6-7): pure
// functions that turn one list run into row creates and updates. No database
// here; the caller loads the company's jobs and applies the plan.

import { jobKey } from "./fingerprint.js";
import { isListedOutsideSlovenia } from "./location-skip.js";

export type JobStatus = "OPEN" | "STALE" | "CLOSED";
export type DetailStatus = "PENDING" | "DONE" | "FAILED" | "SKIPPED";

/** Missing from this many successful list runs in a row → closed. */
export const MISSES_TO_CLOSE = 2;
/** Reappearing within this many days of closing reopens the same row. */
export const REOPEN_WITHIN_DAYS = 30;
/** Still listed and first seen this many months ago → stale. */
export const STALE_AFTER_MONTHS = 6;
/** Detail fetch attempts before a job is marked FAILED. */
export const MAX_DETAIL_ATTEMPTS = 3;

/** A company's job row as the lifecycle needs it. */
export type ExistingJob = {
  id: number;
  fingerprint: string;
  title: string;
  url: string;
  listedLocation: string | null;
  status: JobStatus;
  missedRuns: number;
  firstSeenAt: Date;
  closedAt: Date | null;
};

/** A job found by this run's list stage, with its fingerprint. */
export type ListedJobWithFingerprint = {
  title: string;
  url: string;
  listedLocation: string | null;
  fingerprint: string;
};

export type JobUpdateData = {
  status?: JobStatus;
  missedRuns?: number;
  lastSeenAt?: Date;
  closedAt?: Date | null;
  fingerprint?: string;
  title?: string;
  url?: string;
  listedLocation?: string | null;
};

export type JobUpdate = { id: number; data: JobUpdateData };

export type JobCreate = {
  fingerprint: string;
  title: string;
  url: string;
  listedLocation: string | null;
  status: JobStatus;
  detailStatus: DetailStatus;
  inSlovenia: boolean;
  firstSeenAt: Date;
  lastSeenAt: Date;
};

export type RunStats = { seen: number; new: number; reopened: number; urlChanged: number; closed: number };

export type ListRunPlan = { creates: JobCreate[]; updates: JobUpdate[]; stats: RunStats };

const DAY_MS = 24 * 60 * 60 * 1000;
const isOpen = (j: ExistingJob) => j.status !== "CLOSED";

/** A run where the job count falls from more than 3 to 0 is a failed run: nothing changes. */
export function isFailedRun(previousOpenCount: number, foundCount: number): boolean {
  return previousOpenCount > 3 && foundCount === 0;
}

/** Status of a job that is listed in this run: Stale once first seen 6+ months ago. */
export function listedStatus(firstSeenAt: Date, now: Date): "OPEN" | "STALE" {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - STALE_AFTER_MONTHS);
  return firstSeenAt.getTime() <= cutoff.getTime() ? "STALE" : "OPEN";
}

/** A closed job that reappears within 30 days of closing gets its row back. */
export function canReopen(closedAt: Date | null, now: Date): boolean {
  return closedAt !== null && now.getTime() - closedAt.getTime() <= REOPEN_WITHIN_DAYS * DAY_MS;
}

function seenData(job: ExistingJob, now: Date): JobUpdateData {
  return { status: listedStatus(job.firstSeenAt, now), missedRuns: 0, lastSeenAt: now };
}

/** The latest listing's title, url and location, only the ones that changed. */
function listingChanges(job: ExistingJob, listed: ListedJobWithFingerprint): JobUpdateData {
  const data: JobUpdateData = {};
  if (listed.title !== job.title) data.title = listed.title;
  if (listed.url !== job.url) data.url = listed.url;
  if (listed.listedLocation !== job.listedLocation) data.listedLocation = listed.listedLocation;
  return data;
}

function missedData(job: ExistingJob, now: Date): JobUpdateData {
  const missedRuns = job.missedRuns + 1;
  return missedRuns >= MISSES_TO_CLOSE ? { missedRuns, status: "CLOSED", closedAt: now } : { missedRuns };
}

/**
 * Plans one successful list run for a company. `existing` is every row of the
 * company (any status), `listed` is what the list stage found. Matching order:
 * 1. same fingerprint as an open or stale row → still listed
 * 2. same fingerprint as a row closed within 30 days → that row reopens
 *    (details are kept, no new detail fetch)
 * 3. URL-change fallback: per title + listed location, exactly one open row
 *    missing and exactly one new fingerprint → the same job with a new URL
 * 4. anything else → a new row (PENDING, or SKIPPED when listed clearly
 *    outside Slovenia)
 * Open rows not listed get a miss; the second miss in a row closes them.
 */
export function planListRun(input: {
  existing: readonly ExistingJob[];
  listed: readonly ListedJobWithFingerprint[];
  now: Date;
}): ListRunPlan {
  const { existing, now } = input;
  const updates: JobUpdate[] = [];
  const creates: JobCreate[] = [];
  const stats: RunStats = { seen: 0, new: 0, reopened: 0, urlChanged: 0, closed: 0 };

  // One entry per fingerprint.
  const seenFps = new Set<string>();
  const listed = input.listed.filter((j) => !seenFps.has(j.fingerprint) && seenFps.add(j.fingerprint));

  const openByFp = new Map<string, ExistingJob>();
  for (const job of existing) if (isOpen(job) && !openByFp.has(job.fingerprint)) openByFp.set(job.fingerprint, job);
  const matched = new Set<number>();

  // 1. Still listed.
  let rest: ListedJobWithFingerprint[] = [];
  for (const l of listed) {
    const job = openByFp.get(l.fingerprint);
    if (!job) {
      rest.push(l);
      continue;
    }
    matched.add(job.id);
    updates.push({ id: job.id, data: { ...listingChanges(job, l), ...seenData(job, now) } });
    stats.seen++;
  }

  // 2. Reopen recently closed rows.
  const remaining: ListedJobWithFingerprint[] = [];
  for (const l of rest) {
    const closed = existing
      .filter((j) => j.status === "CLOSED" && j.fingerprint === l.fingerprint && canReopen(j.closedAt, now))
      .sort((a, b) => b.closedAt!.getTime() - a.closedAt!.getTime())[0];
    if (!closed) {
      remaining.push(l);
      continue;
    }
    matched.add(closed.id);
    updates.push({ id: closed.id, data: { ...listingChanges(closed, l), ...seenData(closed, now), closedAt: null } });
    stats.reopened++;
  }
  rest = remaining;

  // 3. URL-change fallback.
  const missingByKey = new Map<string, ExistingJob[]>();
  for (const job of existing) {
    if (!isOpen(job) || matched.has(job.id)) continue;
    const key = jobKey(job.title, job.listedLocation);
    missingByKey.set(key, [...(missingByKey.get(key) ?? []), job]);
  }
  const newByKey = new Map<string, ListedJobWithFingerprint[]>();
  for (const l of rest) {
    const key = jobKey(l.title, l.listedLocation);
    newByKey.set(key, [...(newByKey.get(key) ?? []), l]);
  }
  const unmatched: ListedJobWithFingerprint[] = [];
  for (const [key, news] of newByKey) {
    const missing = missingByKey.get(key) ?? [];
    if (news.length === 1 && missing.length === 1) {
      const [job] = missing;
      const [l] = news;
      matched.add(job.id);
      updates.push({ id: job.id, data: { ...listingChanges(job, l), fingerprint: l.fingerprint, ...seenData(job, now) } });
      stats.urlChanged++;
    } else {
      unmatched.push(...news);
    }
  }

  // 4. New rows.
  for (const l of unmatched) {
    const skipped = isListedOutsideSlovenia(l.listedLocation);
    creates.push({
      fingerprint: l.fingerprint,
      title: l.title,
      url: l.url,
      listedLocation: l.listedLocation,
      status: "OPEN",
      detailStatus: skipped ? "SKIPPED" : "PENDING",
      inSlovenia: false,
      firstSeenAt: now,
      lastSeenAt: now,
    });
    stats.new++;
  }

  // Misses.
  for (const job of existing) {
    if (!isOpen(job) || matched.has(job.id)) continue;
    const data = missedData(job, now);
    if (data.status === "CLOSED") stats.closed++;
    updates.push({ id: job.id, data });
  }

  return { creates, updates, stats };
}

/**
 * Plans a run whose page hash matched the last snapshot: the page lists the
 * same jobs as the last successful run. Rows seen then (missedRuns = 0) are
 * seen again; rows missing then are missing again, so they still close.
 */
export function planUnchangedRun(input: { existing: readonly ExistingJob[]; now: Date }): ListRunPlan {
  const { now } = input;
  const updates: JobUpdate[] = [];
  const stats: RunStats = { seen: 0, new: 0, reopened: 0, urlChanged: 0, closed: 0 };
  for (const job of input.existing) {
    if (!isOpen(job)) continue;
    if (job.missedRuns === 0) {
      updates.push({ id: job.id, data: seenData(job, now) });
      stats.seen++;
    } else {
      const data = missedData(job, now);
      if (data.status === "CLOSED") stats.closed++;
      updates.push({ id: job.id, data });
    }
  }
  return { creates: [], updates, stats };
}

/**
 * A failed detail fetch or classification: one more attempt used. The third
 * failure marks the job FAILED, after which it is classified from its title
 * and listedLocation alone.
 */
export function detailFailure(detailAttempts: number): { detailAttempts: number; detailStatus: "PENDING" | "FAILED" } {
  const attempts = detailAttempts + 1;
  return { detailAttempts: attempts, detailStatus: attempts >= MAX_DETAIL_ATTEMPTS ? "FAILED" : "PENDING" };
}
