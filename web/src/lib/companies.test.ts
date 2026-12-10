import { describe, expect, it } from "vitest";
import { newThisWeekByCompany } from "./companies";
import type { ListedJob } from "./job";

// Ljubljana is UTC+1 in winter.
const now = new Date("2026-12-07T10:00:00Z");

let id = 0;
function job(companySlug: string, firstSeen: string): ListedJob {
  return {
    id: ++id,
    title: "Developer",
    url: "https://example.com/job",
    companyName: companySlug,
    companySlug,
    group: null,
    category: null,
    seniority: null,
    workMode: null,
    cities: [],
    summary: null,
    stale: false,
    firstSeenAt: new Date(firstSeen),
  };
}

describe("newThisWeekByCompany", () => {
  it("counts jobs first seen in the last 7 calendar days, per company", () => {
    const counts = newThisWeekByCompany(
      [
        job("acme", "2026-12-07T06:00:00Z"), // today
        job("acme", "2026-12-01T06:00:00Z"), // 6 days ago
        job("acme", "2026-11-30T06:00:00Z"), // 7 days ago
        job("beta", "2026-12-06T22:30:00Z"), // 23:30 Ljubljana, yesterday
      ],
      now,
    );
    expect(counts.get("acme")).toBe(2);
    expect(counts.get("beta")).toBe(1);
  });

  it("leaves out companies with nothing new", () => {
    expect(newThisWeekByCompany([job("acme", "2026-11-01T06:00:00Z")], now).has("acme")).toBe(false);
  });
});
