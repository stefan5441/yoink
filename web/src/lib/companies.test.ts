import { describe, expect, it } from "vitest";
import { companyProfiles } from "./companies";
import type { ListedJob } from "./job";

// Ljubljana is UTC+1 in winter.
const now = new Date("2026-12-07T10:00:00Z");

let id = 0;
function job(over: Partial<ListedJob> = {}): ListedJob {
  return {
    id: ++id,
    title: "Developer",
    url: "https://example.com/job",
    companyName: "Acme",
    companySlug: "acme",
    group: null,
    category: null,
    seniority: null,
    workMode: null,
    cities: [],
    summary: null,
    stale: false,
    firstSeenAt: new Date("2026-11-01T06:00:00Z"),
    ...over,
  };
}

describe("companyProfiles", () => {
  it("leaves companies without jobs out of the map", () => {
    expect(companyProfiles([], now).size).toBe(0);
    const p = companyProfiles([job({ companySlug: "acme" })], now);
    expect([...p.keys()]).toEqual(["acme"]);
  });

  it("counts jobs first seen in the last 7 calendar days", () => {
    const p = companyProfiles(
      [
        job({ firstSeenAt: new Date("2026-12-07T06:00:00Z") }), // today
        job({ firstSeenAt: new Date("2026-12-01T06:00:00Z") }), // 6 days ago
        job({ firstSeenAt: new Date("2026-11-30T06:00:00Z") }), // 7 days ago
      ],
      now,
    ).get("acme")!;
    expect(p.newThisWeek).toBe(2);
  });

  it("lists the top 3 categories by count, taxonomy order on ties, and counts the rest", () => {
    const p = companyProfiles(
      [
        job({ category: "backend" }),
        job({ category: "mobile" }),
        job({ category: "mobile" }),
        job({ category: "frontend" }),
        job({ category: "fullstack" }),
        job({ category: null }),
      ],
      now,
    ).get("acme")!;
    expect(p.topCategories).toEqual(["mobile", "frontend", "backend"]);
    expect(p.moreCategories).toBe(1);
  });

  it("lists the top 2 cities by job count and counts the rest", () => {
    const p = companyProfiles(
      [
        job({ cities: ["Maribor"] }),
        job({ cities: ["Ljubljana", "Maribor"] }),
        job({ cities: ["Ljubljana", "Ljubljana"] }), // counted once per job
        job({ cities: ["Ljubljana"] }),
        job({ cities: ["Koper"] }),
        job({ cities: ["Kranj"] }),
      ],
      now,
    ).get("acme")!;
    expect(p.cities).toEqual(["Ljubljana", "Maribor"]);
    expect(p.moreCities).toBe(2);
  });

  it("flags companies with a remote job and keeps companies apart", () => {
    const p = companyProfiles([job({ workMode: "remote" }), job({ companySlug: "beta", workMode: "hybrid" })], now);
    expect(p.get("acme")!.remote).toBe(true);
    expect(p.get("beta")!.remote).toBe(false);
  });
});
