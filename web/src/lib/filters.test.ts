import { describe, expect, it } from "vitest";
import {
  activeFilterChips,
  applyFilters,
  facetCounts,
  parseFilters,
  serializeFilters,
  toggleFilter,
} from "./filters";
import type { ListedJob } from "./job";

function job(over: Partial<ListedJob>): ListedJob {
  return {
    id: 1,
    title: "Developer",
    url: "https://example.com/jobs/1",
    companyName: "Example",
    companySlug: "example",
    group: "engineering",
    category: "backend",
    seniority: "mid",
    workMode: "hybrid",
    cities: ["Ljubljana"],
    summary: null,
    stale: false,
    firstSeenAt: new Date("2026-12-01T08:00:00Z"),
    ...over,
  };
}

const jobs = [
  job({ id: 1 }),
  job({ id: 2, category: "frontend", workMode: "remote", cities: ["Maribor", "Ljubljana"] }),
  job({ id: 3, group: "design", category: "ux_ui", seniority: "senior", cities: [] }),
  job({ id: 4, group: "business", category: "sales", cities: ["Koper"] }),
];
const ids = (list: ListedJob[]) => list.map((j) => j.id);

describe("parseFilters", () => {
  it("defaults to Engineering and Design", () => {
    expect(parseFilters({})).toEqual({
      groups: ["engineering", "design"],
      categories: [],
      seniorities: [],
      workModes: [],
      cities: [],
    });
  });

  it("treats an empty groups param as no groups", () => {
    expect(parseFilters({ groups: "" }).groups).toEqual([]);
  });

  it("reads comma lists, ignores unknown values and keeps taxonomy order", () => {
    const f = parseFilters({ groups: "business,engineering,nope", level: "senior,junior,x", mode: "remote" });
    expect(f.groups).toEqual(["engineering", "business"]);
    expect(f.seniorities).toEqual(["junior", "senior"]);
    expect(f.workModes).toEqual(["remote"]);
  });

  it("drops categories whose group is off", () => {
    expect(parseFilters({ cat: "frontend,sales" }).categories).toEqual(["frontend"]);
  });

  it("dedupes cities case-insensitively, keeping the first spelling", () => {
    expect(parseFilters({ city: "Ljubljana,ljubljana,Maribor" }).cities).toEqual(["Ljubljana", "Maribor"]);
  });
});

describe("serializeFilters", () => {
  it("is empty for the default view", () => {
    expect(serializeFilters(parseFilters({}))).toBe("");
  });

  it("round-trips and keeps commas readable", () => {
    const qs = "groups=engineering,business&cat=frontend&level=senior&mode=remote,hybrid&city=Novo%20mesto";
    const params = Object.fromEntries(new URLSearchParams(qs));
    const f = parseFilters(params);
    expect(f.cities).toEqual(["Novo mesto"]);
    expect(f.workModes).toEqual(["hybrid", "remote"]);
    expect(serializeFilters(f)).toBe(
      "groups=engineering,business&cat=frontend&level=senior&mode=hybrid,remote&city=Novo%20mesto",
    );
  });

  it("writes an empty groups param when every group is off", () => {
    expect(serializeFilters({ ...parseFilters({}), groups: [] })).toBe("groups=");
  });
});

describe("toggleFilter", () => {
  it("turning a group off drops its categories", () => {
    const f = parseFilters({ cat: "frontend,ux_ui" });
    const next = toggleFilter(f, "groups", "engineering");
    expect(next.groups).toEqual(["design"]);
    expect(next.categories).toEqual(["ux_ui"]);
  });

  it("toggles cities case-insensitively", () => {
    const f = parseFilters({ city: "Ljubljana" });
    expect(toggleFilter(f, "cities", "ljubljana").cities).toEqual([]);
    expect(toggleFilter(f, "cities", "Maribor").cities).toEqual(["Ljubljana", "Maribor"]);
  });
});

describe("applyFilters", () => {
  it("shows Engineering and Design by default", () => {
    expect(ids(applyFilters(jobs, parseFilters({})))).toEqual([1, 2, 3]);
  });

  it("ANDs across filters and ORs within one", () => {
    expect(ids(applyFilters(jobs, parseFilters({ cat: "frontend,backend", mode: "remote" })))).toEqual([2]);
  });

  it("matches a city if any of the job's cities matches", () => {
    expect(ids(applyFilters(jobs, parseFilters({ city: "maribor" })))).toEqual([2]);
    expect(ids(applyFilters(jobs, parseFilters({ city: "Ljubljana" })))).toEqual([1, 2]);
  });
});

describe("facetCounts", () => {
  it("counts each option against the other active filters", () => {
    const facets = facetCounts(jobs, parseFilters({ mode: "remote" }));
    expect(facets.categories.get("frontend")).toBe(1);
    expect(facets.categories.get("backend")).toBeUndefined();
    // the work-mode facet ignores the work-mode filter itself
    expect(facets.workModes.get("hybrid")).toBe(2);
    // every city is listed, 0 when nothing matches, ordered by jobs overall so the list doesn't jump
    expect(facets.cities).toEqual([
      { name: "Ljubljana", count: 1 },
      { name: "Koper", count: 0 },
      { name: "Maribor", count: 1 },
    ]);
  });

  it("counts groups that are off, ignoring the category filter", () => {
    const facets = facetCounts(jobs, parseFilters({ cat: "frontend" }));
    expect(facets.groups.get("business")).toBe(1);
    expect(facets.groups.get("engineering")).toBe(2);
  });
});

describe("activeFilterChips", () => {
  it("is empty for the default view", () => {
    expect(activeFilterChips(parseFilters({}))).toEqual([]);
  });

  it("gives one chip per filter, each removing only itself", () => {
    const f = parseFilters({ cat: "frontend", level: "senior", mode: "remote", city: "Maribor" });
    const chips = activeFilterChips(f);
    expect(chips.map((c) => c.label)).toEqual(["Frontend", "Senior", "Remote", "Maribor"]);
    expect(serializeFilters(chips[0].next)).toBe("level=senior&mode=remote&city=Maribor");
    expect(serializeFilters(chips[3].next)).toBe("cat=frontend&level=senior&mode=remote");
  });

  it("shows changed groups as one chip that resets them to the default", () => {
    const f = parseFilters({ groups: "engineering,product", cat: "frontend,product_owner" });
    const [show, ...rest] = activeFilterChips(f);
    expect(show.label).toBe("Show: Engineering, Product & Delivery");
    expect(show.next.groups).toEqual(["engineering", "design"]);
    expect(show.next.categories).toEqual(["frontend"]);
    expect(rest.map((c) => c.label)).toEqual(["Frontend", "Product Owner"]);
  });

  it("names an empty group selection", () => {
    expect(activeFilterChips(parseFilters({ groups: "" }))[0].label).toBe("Show: nothing");
  });
});
