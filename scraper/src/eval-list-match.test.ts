import { describe, expect, it } from "vitest";
import { matchListJobs, normLocation, normUrl, TODO } from "./eval-list-match.js";

describe("normUrl", () => {
  it("ignores www, host case and a trailing slash, keeps query and fragment", () => {
    expect(normUrl("https://WWW.Acme.si/jobs/1/")).toBe("acme.si/jobs/1");
    expect(normUrl("https://acme.si/careers/?job=7#op-1")).toBe("acme.si/careers?job=7#op-1");
  });
});

describe("normLocation", () => {
  it("treats null and empty alike and ignores case and spacing", () => {
    expect(normLocation(null)).toBe(normLocation("  "));
    expect(normLocation("Ljubljana,  Slovenia")).toBe("ljubljana, slovenia");
  });
});

describe("matchListJobs", () => {
  const f = (title: string, url: string, listedLocation: string | null = null) => ({ title, url, listedLocation });

  it("reports matched, missing and extra jobs", () => {
    const r = matchListJobs(
      [f("Frontend Developer", "https://acme.si/1"), f("QA Engineer", "https://acme.si/2")],
      [f("frontend developer", "https://acme.si/1"), f("Open application", "https://acme.si/9")],
    );
    expect(r.pairs).toHaveLength(1);
    expect(r.missing.map((j) => j.title)).toEqual(["QA Engineer"]);
    expect(r.extra.map((j) => j.title)).toEqual(["Open application"]);
  });

  it("pairs repeated titles by url first, then by location", () => {
    const expected = [
      f("Software Developer", "https://acme.si/2", "Serbia"),
      f("Software Developer", "https://acme.si/1", "Slovenia"),
    ];
    const found = [f("Software Developer", "https://acme.si/1", "Slovenia"), f("Software Developer", "https://acme.si/2", "Serbia")];
    const r = matchListJobs(expected, found);
    for (const [e, a] of r.pairs) expect(a.url).toBe(e.url);

    const byLocation = matchListJobs(
      [f("Dev", TODO, "Serbia"), f("Dev", TODO, "Slovenia")],
      [f("Dev", "https://acme.si/1", "Slovenia"), f("Dev", "https://acme.si/2", "Serbia")],
    );
    for (const [e, a] of byLocation.pairs) expect(a.listedLocation).toBe(e.listedLocation);
  });

  it("still pairs a job whose url is wrong, so the url can be scored", () => {
    const r = matchListJobs([f("Dev", "https://acme.si/1")], [f("Dev", "https://acme.si/careers")]);
    expect(r.pairs).toHaveLength(1);
  });
});
