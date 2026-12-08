import { describe, expect, it } from "vitest";
import {
  CATEGORIES,
  CATEGORY_IDS,
  GROUPS,
  groupForCategory,
  isInSlovenia,
  normalizeTitle,
  resolveJobUrl,
  resolveLocation,
} from "./taxonomy.js";

describe("taxonomy", () => {
  it("maps every category to a valid group", () => {
    for (const id of CATEGORY_IDS) {
      expect(GROUPS).toContain(groupForCategory(id));
    }
  });

  it("has the category counts from design.md", () => {
    const count = (g: string) => Object.values(CATEGORIES).filter((c) => c.group === g).length;
    expect(count("engineering")).toBe(13);
    expect(count("design")).toBe(3);
    expect(count("product")).toBe(4);
    expect(count("it_ops")).toBe(2);
    expect(count("business")).toBe(7);
  });
});

describe("isInSlovenia", () => {
  it.each([
    [["SI"], true],
    [["si"], true],
    [["SI", "HR"], true],
    [["EU"], false],
    [["SI", "EU"], true],
    [["HR"], false],
    [["US", "DE"], false],
    [[], false],
  ])("%j -> %s", (countries, expected) => {
    expect(isInSlovenia(countries)).toBe(expected);
  });
});

describe("resolveLocation", () => {
  it("keeps a job-specific location, normalizing country codes", () => {
    expect(resolveLocation({ cities: [" Maribor "], countries: ["si", "HR", "SI"], locationInferred: false })).toEqual({
      cities: ["Maribor"],
      countries: ["SI", "HR"],
      locationInferred: false,
    });
  });

  it("defaults to Slovenia when no country is given", () => {
    expect(resolveLocation({ cities: [], countries: [], locationInferred: false })).toEqual({
      cities: [],
      countries: ["SI"],
      locationInferred: true,
    });
  });

  it("keeps a region as an explicit location outside Slovenia", () => {
    const loc = resolveLocation({ cities: [], countries: ["apac"], locationInferred: false });
    expect(loc).toEqual({ cities: [], countries: ["APAC"], locationInferred: false });
    expect(isInSlovenia(loc.countries)).toBe(false);
  });

  it("turns region names into codes and moves a region out of the cities", () => {
    expect(resolveLocation({ cities: ["APAC", "Singapore"], countries: ["North America", "Latin America"], locationInferred: false })).toEqual({
      cities: ["Singapore"],
      countries: ["NORAM", "LATAM", "APAC"],
      locationInferred: false,
    });
  });

  it("counts EMEA as Slovenian only when SI is listed too", () => {
    expect(isInSlovenia(resolveLocation({ cities: [], countries: ["EMEA"], locationInferred: false }).countries)).toBe(false);
    expect(isInSlovenia(resolveLocation({ cities: [], countries: ["SI", "EMEA"], locationInferred: false }).countries)).toBe(true);
  });

  it("drops the cities and countries when the model says the location is inferred", () => {
    expect(resolveLocation({ cities: ["Ljubljana"], countries: ["US"], locationInferred: true })).toEqual({
      cities: [],
      countries: ["SI"],
      locationInferred: true,
    });
  });
});

describe("resolveJobUrl", () => {
  const careers = "https://www.celtra.com/careers/openings/";

  it("makes relative urls absolute", () => {
    expect(resolveJobUrl("/careers/job/123", [], careers)).toEqual({
      url: "https://www.celtra.com/careers/job/123",
    });
  });

  it("accepts the same site with or without www and subdomains", () => {
    expect(resolveJobUrl("https://celtra.com/x", [], careers).url).toBe("https://celtra.com/x");
    expect(resolveJobUrl("https://jobs.celtra.com/x", [], careers).url).toBe("https://jobs.celtra.com/x");
  });

  it("accepts off-domain urls that the careers page links to", () => {
    const ats = "https://jobs.lever.co/celtra/abc";
    expect(resolveJobUrl(ats, [ats], careers)).toEqual({ url: ats });
  });

  it("accepts other urls on a host the careers page links to (embedded boards)", () => {
    const board = "https://celtra.fledgehr.com/jobs/2";
    expect(resolveJobUrl(board, ["https://celtra.fledgehr.com/jobs/1"], careers)).toEqual({ url: board });
  });

  it("falls back to the careers page for unknown off-domain urls", () => {
    const r = resolveJobUrl("https://evil.example.com/job", [], careers);
    expect(r.url).toBe(careers);
    expect(r.warning).toBeDefined();
  });

  it("falls back to the careers page when the url is missing", () => {
    expect(resolveJobUrl(null, [], careers)).toEqual({ url: careers });
    expect(resolveJobUrl("  ", [], careers)).toEqual({ url: careers });
  });

  it("rejects mailto links", () => {
    expect(resolveJobUrl("mailto:jobs@celtra.com", [], careers).url).toBe(careers);
  });
});

describe("normalizeTitle", () => {
  it("collapses whitespace and case", () => {
    expect(normalizeTitle("  Senior  Backend\nEngineer ")).toBe("senior backend engineer");
  });
});
