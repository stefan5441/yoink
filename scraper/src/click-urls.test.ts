import { describe, expect, it } from "vitest";
import { applyClickedUrls, jobsWithoutOwnUrl } from "./click-urls.js";

const careers = "https://www.acme.si/careers/";
const job = (title: string, url = careers) => ({ title, url, listedLocation: null });

describe("jobsWithoutOwnUrl", () => {
  it("picks jobs whose url is the careers page itself, not anchors or own pages", () => {
    const jobs = [job("A"), job("B", "https://acme.si/careers"), job("C", `${careers}#op-1`), job("D", "https://acme.si/careers/d")];
    expect(jobsWithoutOwnUrl(jobs, careers)).toEqual([0, 1]);
  });
});

describe("applyClickedUrls", () => {
  it("sets the clicked url and leaves other jobs alone", () => {
    const jobs = [job("A"), job("B")];
    const r = applyClickedUrls(jobs, new Map([[0, "https://www.acme.si/careers/a/"]]), careers, []);
    expect(r.jobs.map((j) => j.url)).toEqual(["https://www.acme.si/careers/a/", careers]);
    expect(r.warnings).toEqual([]);
    expect(jobs[0].url).toBe(careers); // input not mutated
  });

  it("keeps the careers page for off-site urls, unless the page links to that host", () => {
    const off = new Map([[0, "https://tracker.example.com/x"]]);
    expect(applyClickedUrls([job("A")], off, careers, []).jobs[0].url).toBe(careers);
    expect(applyClickedUrls([job("A")], off, careers, ["https://tracker.example.com/"]).jobs[0].url).toBe("https://tracker.example.com/x");
  });

  it("ignores a click that went back to the careers page", () => {
    expect(applyClickedUrls([job("A")], new Map([[0, "https://acme.si/careers"]]), careers, []).jobs[0].url).toBe(careers);
  });

  it("keeps the careers page when two jobs' clicks open the same url", () => {
    const apply = "https://acme.si/apply";
    const r = applyClickedUrls([job("A"), job("B")], new Map([[0, apply], [1, `${apply}/`]]), careers, []);
    expect(r.jobs.map((j) => j.url)).toEqual([careers, careers]);
    expect(r.warnings).toHaveLength(2);
  });
});
