import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor, pageAfter, sectionTotals } from "./pagination";

// Newest first, like getVisibleJobs: ids 10..1, one per hour, with a tie on firstSeenAt for ids 6 and 5.
const base = Date.parse("2026-12-02T09:00:00Z");
const jobs = [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((id) => ({
  id,
  firstSeenAt: new Date(base - (id === 5 ? 4 : 10 - id) * 3_600_000),
}));
const ids = (list: { id: number }[]) => list.map((j) => j.id);

describe("encodeCursor / decodeCursor", () => {
  it("round-trips the sort key", () => {
    const job = { id: 42, firstSeenAt: new Date("2026-12-01T10:00:00Z") };
    expect(decodeCursor(encodeCursor(job))).toEqual({ firstSeenAt: job.firstSeenAt.getTime(), id: 42 });
  });

  it("rejects anything else", () => {
    for (const bad of ["", "abc", "12_", "_3", "1.5_3", "-1_3", "1_3_4", "1_3 "]) expect(decodeCursor(bad)).toBeNull();
  });
});

describe("pageAfter", () => {
  it("returns the first page and a cursor when there are more", () => {
    const first = pageAfter(jobs, null, 4);
    expect(ids(first.jobs)).toEqual([10, 9, 8, 7]);
    expect(first.nextCursor).toBe(encodeCursor(jobs[3]));
  });

  it("walks every job exactly once, breaking firstSeenAt ties by id", () => {
    expect(jobs[4].firstSeenAt.getTime()).toBe(jobs[5].firstSeenAt.getTime());
    const seen: number[] = [];
    let cursor: string | null = null;
    do {
      const page: { jobs: typeof jobs; nextCursor: string | null } = pageAfter(jobs, cursor, 3);
      seen.push(...ids(page.jobs));
      cursor = page.nextCursor;
    } while (cursor);
    expect(seen).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  });

  it("splits a tie across pages without repeats", () => {
    const first = pageAfter(jobs, null, 5); // ends at id 6, which ties with id 5
    expect(ids(pageAfter(jobs, first.nextCursor, 5).jobs)).toEqual([5, 4, 3, 2, 1]);
  });

  it("has no cursor on the last page, including an exact fit", () => {
    expect(pageAfter(jobs, encodeCursor(jobs[6]), 5)).toEqual({ jobs: jobs.slice(7), nextCursor: null });
    expect(pageAfter(jobs, null, 10).nextCursor).toBeNull();
  });

  it("continues after a cursor job that has since disappeared", () => {
    const cursor = encodeCursor(jobs[3]); // id 7
    const without7 = jobs.filter((j) => j.id !== 7);
    expect(ids(pageAfter(without7, cursor, 3).jobs)).toEqual([6, 5, 4]);
  });

  it("returns nothing for an empty list, a cursor past the end or a bad cursor", () => {
    expect(pageAfter([], null)).toEqual({ jobs: [], nextCursor: null });
    expect(pageAfter(jobs, encodeCursor(jobs[9]))).toEqual({ jobs: [], nextCursor: null });
    expect(pageAfter(jobs, "nonsense")).toEqual({ jobs: [], nextCursor: null });
  });
});

describe("sectionTotals", () => {
  it("counts jobs per date bucket", () => {
    const now = new Date("2026-12-02T10:00:00Z");
    const at = (iso: string) => ({ firstSeenAt: new Date(iso) });
    expect(
      sectionTotals([at("2026-12-02T08:00:00Z"), at("2026-11-30T08:00:00Z"), at("2026-11-29T08:00:00Z"), at("2026-10-01T08:00:00Z")], now),
    ).toEqual({ today: 1, week: 2, older: 1 });
    expect(sectionTotals([], now)).toEqual({ today: 0, week: 0, older: 0 });
  });
});
