import { describe, expect, it } from "vitest";
import { fingerprintJobs } from "./fingerprint.js";
import {
  detailFailure,
  isFailedRun,
  listedStatus,
  planListRun,
  planUnchangedRun,
  type ExistingJob,
  type JobUpdateData,
  type ListedJobWithFingerprint,
} from "./lifecycle.js";

const careers = "https://acme.si/careers";
const now = new Date("2026-12-01T05:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 24 * 60 * 60 * 1000);

/** Listed jobs with real fingerprints, as one list run would produce them. */
function listing(...jobs: { title: string; url?: string; listedLocation?: string | null }[]): ListedJobWithFingerprint[] {
  const full = jobs.map((j) => ({ url: careers, listedLocation: "Ljubljana", ...j }));
  const fps = fingerprintJobs("acme", careers, full);
  return full.map((j, i) => ({ ...j, fingerprint: fps[i] }));
}

let nextId = 1;
/** An existing row for a listed job. */
function row(l: ListedJobWithFingerprint, over: Partial<ExistingJob> = {}): ExistingJob {
  return {
    id: nextId++,
    fingerprint: l.fingerprint,
    title: l.title,
    url: l.url,
    listedLocation: l.listedLocation,
    status: "OPEN",
    missedRuns: 0,
    firstSeenAt: daysAgo(10),
    closedAt: null,
    ...over,
  };
}

const updateFor = (plan: { updates: { id: number; data: JobUpdateData }[] }, id: number) =>
  plan.updates.find((u) => u.id === id)?.data;

describe("isFailedRun", () => {
  it("fails when the count drops from more than 3 to 0", () => {
    expect(isFailedRun(4, 0)).toBe(true);
    expect(isFailedRun(3, 0)).toBe(false);
    expect(isFailedRun(10, 1)).toBe(false);
    expect(isFailedRun(0, 0)).toBe(false);
  });
});

describe("planListRun", () => {
  it("creates new jobs as OPEN and PENDING", () => {
    const plan = planListRun({ existing: [], listed: listing({ title: "Dev", url: "https://acme.si/careers/1" }), now });
    expect(plan.creates).toEqual([
      expect.objectContaining({ title: "Dev", status: "OPEN", detailStatus: "PENDING", inSlovenia: false, firstSeenAt: now, lastSeenAt: now }),
    ]);
    expect(plan.stats).toMatchObject({ new: 1, seen: 0, closed: 0 });
  });

  it("marks jobs listed clearly outside Slovenia as SKIPPED", () => {
    const plan = planListRun({ existing: [], listed: listing({ title: "Dev", listedLocation: "Barcelona, Spain" }), now });
    expect(plan.creates[0]).toMatchObject({ detailStatus: "SKIPPED", inSlovenia: false });
  });

  it("extends a still-listed job and resets its misses", () => {
    const [l] = listing({ title: "Dev" });
    const job = row(l, { missedRuns: 1 });
    const plan = planListRun({ existing: [job], listed: [l], now });
    expect(plan.creates).toEqual([]);
    expect(updateFor(plan, job.id)).toEqual({ status: "OPEN", missedRuns: 0, lastSeenAt: now });
  });

  it("closes a job missing from 2 successful runs in a row", () => {
    const [l, other] = listing({ title: "Dev" }, { title: "QA" });
    const job = row(l);
    const run1 = planListRun({ existing: [job], listed: [other], now });
    expect(updateFor(run1, job.id)).toEqual({ missedRuns: 1 });
    expect(run1.stats.closed).toBe(0);

    const run2 = planListRun({ existing: [{ ...job, missedRuns: 1 }], listed: [other], now });
    expect(updateFor(run2, job.id)).toEqual({ missedRuns: 2, status: "CLOSED", closedAt: now });
    expect(run2.stats.closed).toBe(1);
  });

  it("reopens the same row when a job reappears within 30 days, without a new detail fetch", () => {
    const [l] = listing({ title: "Dev" });
    const job = row(l, { status: "CLOSED", missedRuns: 2, closedAt: daysAgo(30) });
    const plan = planListRun({ existing: [job], listed: [l], now });
    expect(plan.creates).toEqual([]);
    expect(updateFor(plan, job.id)).toEqual({ status: "OPEN", missedRuns: 0, lastSeenAt: now, closedAt: null });
    expect(plan.stats.reopened).toBe(1);
  });

  it("reopens a 6-month-old job as STALE", () => {
    const [l] = listing({ title: "Dev" });
    const job = row(l, { status: "CLOSED", closedAt: daysAgo(5), firstSeenAt: daysAgo(200) });
    expect(updateFor(planListRun({ existing: [job], listed: [l], now }), job.id)?.status).toBe("STALE");
  });

  it("creates a new row when a job reappears after 30 days", () => {
    const [l] = listing({ title: "Dev" });
    const job = row(l, { status: "CLOSED", missedRuns: 2, closedAt: daysAgo(31) });
    const plan = planListRun({ existing: [job], listed: [l], now });
    expect(plan.updates).toEqual([]);
    expect(plan.creates).toHaveLength(1);
    expect(plan.creates[0]).toMatchObject({ fingerprint: l.fingerprint, detailStatus: "PENDING" });
  });

  it("marks a still-listed job first seen 6+ months ago as STALE", () => {
    const [l] = listing({ title: "Dev" });
    const job = row(l, { firstSeenAt: new Date("2026-06-01T05:00:00Z") });
    expect(updateFor(planListRun({ existing: [job], listed: [l], now }), job.id)?.status).toBe("STALE");
    expect(listedStatus(new Date("2026-06-01T05:00:01Z"), now)).toBe("OPEN");
  });

  it("treats one missing and one new job with the same title and location as a URL change", () => {
    const [old] = listing({ title: "Dev", url: "https://acme.si/careers/1" });
    const [moved] = listing({ title: "Dev", url: "https://acme.si/careers/new-1" });
    expect(moved.fingerprint).not.toBe(old.fingerprint);
    const job = row(old);
    const plan = planListRun({ existing: [job], listed: [moved], now });
    expect(plan.creates).toEqual([]);
    expect(updateFor(plan, job.id)).toEqual({
      url: moved.url,
      fingerprint: moved.fingerprint,
      status: "OPEN",
      missedRuns: 0,
      lastSeenAt: now,
    });
    expect(plan.stats).toMatchObject({ urlChanged: 1, new: 0, closed: 0 });
  });

  it("keeps the row when only the listed location of a job-specific URL changes", () => {
    const [before] = listing({ title: "Dev", url: "https://acme.si/careers/1", listedLocation: "Ljubljana" });
    const [after] = listing({ title: "Dev", url: "https://acme.si/careers/1", listedLocation: "Ljubljana, Slovenia" });
    const job = row(before);
    const plan = planListRun({ existing: [job], listed: [after], now });
    expect(plan.creates).toEqual([]);
    expect(updateFor(plan, job.id)).toEqual({ listedLocation: "Ljubljana, Slovenia", status: "OPEN", missedRuns: 0, lastSeenAt: now });
    expect(plan.stats).toMatchObject({ seen: 1, new: 0, closed: 0, urlChanged: 0 });
  });

  it("doesn't apply the URL-change fallback when it is ambiguous", () => {
    const [a, b] = listing({ title: "Dev", url: "https://acme.si/careers/1" }, { title: "Dev", url: "https://acme.si/careers/2" });
    const [c] = listing({ title: "Dev", url: "https://acme.si/careers/3" });
    const plan = planListRun({ existing: [row(a), row(b)], listed: [c], now });
    expect(plan.creates).toHaveLength(1);
    expect(plan.stats).toMatchObject({ urlChanged: 0, new: 1 });
    expect(plan.updates.map((u) => u.data)).toEqual([{ missedRuns: 1 }, { missedRuns: 1 }]);
  });

  it("prefers reopening a closed row over the URL-change fallback", () => {
    const [oldUrl] = listing({ title: "Dev", url: "https://acme.si/careers/1" });
    const [backUrl] = listing({ title: "Dev", url: "https://acme.si/careers/2" });
    const open = row(oldUrl);
    const closed = row(backUrl, { status: "CLOSED", closedAt: daysAgo(3) });
    const plan = planListRun({ existing: [open, closed], listed: [backUrl], now });
    expect(updateFor(plan, closed.id)).toMatchObject({ status: "OPEN", closedAt: null });
    expect(updateFor(plan, open.id)).toEqual({ missedRuns: 1 });
    expect(plan.stats).toMatchObject({ reopened: 1, urlChanged: 0, new: 0 });
  });

  it("collapses duplicate fingerprints within one listing", () => {
    const [l] = listing({ title: "Dev" });
    const plan = planListRun({ existing: [], listed: [l, { ...l }], now });
    expect(plan.creates).toHaveLength(1);
  });

  it("leaves closed rows alone when they aren't listed", () => {
    const [l, other] = listing({ title: "Dev" }, { title: "QA" });
    const job = row(l, { status: "CLOSED", closedAt: daysAgo(3) });
    expect(updateFor(planListRun({ existing: [job], listed: [other], now }), job.id)).toBeUndefined();
  });
});

describe("planUnchangedRun", () => {
  it("extends jobs seen last run and counts another miss for jobs missing last run", () => {
    const [a, b] = listing({ title: "Dev" }, { title: "QA" });
    const seen = row(a);
    const missing = row(b, { missedRuns: 1 });
    const closed = row(b, { status: "CLOSED", closedAt: daysAgo(3) });
    const plan = planUnchangedRun({ existing: [seen, missing, closed], now });
    expect(updateFor(plan, seen.id)).toEqual({ status: "OPEN", missedRuns: 0, lastSeenAt: now });
    expect(updateFor(plan, missing.id)).toEqual({ missedRuns: 2, status: "CLOSED", closedAt: now });
    expect(updateFor(plan, closed.id)).toBeUndefined();
    expect(plan.stats).toMatchObject({ seen: 1, closed: 1, new: 0 });
  });

  it("applies the stale rule", () => {
    const [a] = listing({ title: "Dev" });
    const job = row(a, { firstSeenAt: daysAgo(190) });
    expect(updateFor(planUnchangedRun({ existing: [job], now }), job.id)?.status).toBe("STALE");
  });
});

describe("detailFailure", () => {
  it("retries twice, then marks the job FAILED", () => {
    expect(detailFailure(0)).toEqual({ detailAttempts: 1, detailStatus: "PENDING" });
    expect(detailFailure(1)).toEqual({ detailAttempts: 2, detailStatus: "PENDING" });
    expect(detailFailure(2)).toEqual({ detailAttempts: 3, detailStatus: "FAILED" });
  });
});
