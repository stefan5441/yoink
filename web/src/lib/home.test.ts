import { describe, expect, it } from "vitest";
import { homeStats } from "./home";
import type { ListedJob } from "./job";

// Ljubljana is UTC+1 in winter.
const now = new Date("2026-12-07T10:00:00Z");

let id = 0;
function job(group: string | null, firstSeen: string): ListedJob {
  return {
    id: ++id,
    title: "Developer",
    url: "https://example.com/job",
    companyName: "Acme",
    companySlug: "acme",
    group,
    category: null,
    seniority: null,
    workMode: null,
    cities: [],
    summary: null,
    stale: false,
    firstSeenAt: new Date(firstSeen),
  };
}

describe("homeStats", () => {
  it("counts all jobs and the ones first seen in the last 7 calendar days", () => {
    const stats = homeStats(
      [
        job("engineering", "2026-12-07T06:00:00Z"), // today
        job("engineering", "2026-12-01T06:00:00Z"), // 6 days ago
        job("design", "2026-11-30T06:00:00Z"), // 7 days ago
      ],
      now,
    );
    expect(stats.openJobs).toBe(3);
    expect(stats.newThisWeek).toBe(2);
  });

  it("lists every area, most jobs first, taxonomy order on ties, skipping jobs without an area", () => {
    const stats = homeStats(
      [
        job("design", "2026-10-01T06:00:00Z"),
        job("design", "2026-10-01T06:00:00Z"),
        job("business", "2026-10-01T06:00:00Z"),
        job("engineering", "2026-10-01T06:00:00Z"),
        job(null, "2026-10-01T06:00:00Z"),
      ],
      now,
    );
    expect(stats.areas).toEqual([
      { group: "design", count: 2 },
      { group: "engineering", count: 1 },
      { group: "business", count: 1 },
      { group: "product", count: 0 },
      { group: "it_ops", count: 0 },
    ]);
  });

  it("is all zeros with no jobs", () => {
    const stats = homeStats([], now);
    expect(stats.openJobs).toBe(0);
    expect(stats.newThisWeek).toBe(0);
    expect(stats.areas.every((a) => a.count === 0)).toBe(true);
  });
});
