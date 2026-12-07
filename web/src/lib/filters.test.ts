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
  it("defaults to no filters", () => {
    expect(parseFilters({})).toEqual({
      groups: [],
      categories: [],
      seniorities: [],
      workModes: [],
      cities: [],
    });
  });

  it("treats an empty groups param as no groups", () => {
    expect(parseFilters({ groups: "" }).groups).toEqual([]);
  });

  it("keeps every category when no group is selected", () => {
    expect(parseFilters({ cat: "frontend,sales" }).categories).toEqual(["frontend", "sales"]);
  });

  it("reads comma lists, ignores unknown values and keeps taxonomy order", () => {
    const f = parseFilters({ groups: "business,engineering,nope", level: "senior,junior,x", mode: "remote" });
    expect(f.groups).toEqual(["engineering", "business"]);
    expect(f.seniorities).toEqual(["junior", "senior"]);
    expect(f.workModes).toEqual(["remote"]);
  });

  it("drops categories outside the selected groups", () => {
    expect(parseFilters({ groups: "engineering", cat: "frontend,sales" }).categories).toEqual(["frontend"]);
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

  it("leaves out groups when none is selected", () => {
    expect(serializeFilters({ ...parseFilters({}), groups: [] })).toBe("");
  });
});

describe("toggleFilter", () => {
  it("selecting a group drops categories outside it", () => {
    const f = parseFilters({ cat: "frontend,ux_ui" });
    const next = toggleFilter(f, "groups", "design");
    expect(next.groups).toEqual(["design"]);
    expect(next.categories).toEqual(["ux_ui"]);
  });

  it("deselecting the last group keeps the categories", () => {
    const f = parseFilters({ groups: "design", cat: "ux_ui" });
    const next = toggleFilter(f, "groups", "design");
    expect(next.groups).toEqual([]);
    expect(next.categories).toEqual(["ux_ui"]);
  });

  it("toggles cities case-insensitively", () => {
    const f = parseFilters({ city: "Ljubljana" });
    expect(toggleFilter(f, "cities", "ljubljana").cities).toEqual([]);
    expect(toggleFilter(f, "cities", "Maribor").cities).toEqual(["Ljubljana", "Maribor"]);
  });
});

describe("applyFilters", () => {
  it("shows every job by default", () => {
    expect(ids(applyFilters(jobs, parseFilters({})))).toEqual([1, 2, 3, 4]);
  });

  it("filters by the selected groups", () => {
    expect(ids(applyFilters(jobs, parseFilters({ groups: "design,business" })))).toEqual([3, 4]);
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
    expect(facets.workModes.get("hybrid")).toBe(3);
    // every city is listed, 0 when nothing matches, ordered by jobs overall so the list doesn't jump
    expect(facets.cities).toEqual([
      { name: "Ljubljana", count: 1 },
      { name: "Koper", count: 0 },
      { name: "Maribor", count: 1 },
    ]);
  });

  it("counts groups, ignoring the category filter", () => {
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

  it("gives one chip per selected group; removing one drops categories outside the rest", () => {
    const f = parseFilters({ groups: "engineering,product", cat: "frontend,product_owner" });
    const chips = activeFilterChips(f);
    expect(chips.map((c) => c.label)).toEqual(["Engineering", "Product & Delivery", "Frontend", "Product Owner"]);
    expect(chips[1].next.groups).toEqual(["engineering"]);
    expect(chips[1].next.categories).toEqual(["frontend"]);
  });
});
