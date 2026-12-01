import { describe, expect, it } from "vitest";
import { validateListJobs } from "./list-validate.js";

const careers = "https://acme.si/careers";
const links = ["https://acme.si/careers/1", "https://acme.si/careers/2", "https://acme.jobboard.io/acme/7"];

describe("validateListJobs", () => {
  it("keeps jobs with linked urls and trims fields", () => {
    const { jobs, warnings } = validateListJobs(
      [{ title: "  Frontend   Developer ", url: "https://acme.si/careers/1", listedLocation: " Ljubljana " }],
      links,
      careers,
    );
    expect(jobs).toEqual([{ title: "Frontend Developer", url: "https://acme.si/careers/1", listedLocation: "Ljubljana" }]);
    expect(warnings).toEqual([]);
  });

  it("uses the careers page when a job has no own link", () => {
    const { jobs, warnings } = validateListJobs([{ title: "QA", url: null, listedLocation: "" }], links, careers);
    expect(jobs).toEqual([{ title: "QA", url: careers, listedLocation: null }]);
    expect(warnings).toEqual([]);
  });

  it("falls back to the careers page for off-site urls, with a warning", () => {
    const { jobs, warnings } = validateListJobs(
      [{ title: "QA", url: "https://linkedin.com/jobs/1", listedLocation: null }],
      links,
      careers,
    );
    expect(jobs[0].url).toBe(careers);
    expect(warnings).toHaveLength(1);
  });

  it("accepts urls on an embedded board's host", () => {
    const { jobs } = validateListJobs(
      [{ title: "QA", url: "https://acme.jobboard.io/acme/7", listedLocation: null }],
      links,
      careers,
    );
    expect(jobs[0].url).toBe("https://acme.jobboard.io/acme/7");
  });

  it("warns when a same-site url is not one of the page's links", () => {
    const { jobs, warnings } = validateListJobs(
      [{ title: "QA", url: "https://acme.si/careers/99", listedLocation: null }],
      links,
      careers,
    );
    expect(jobs[0].url).toBe("https://acme.si/careers/99");
    expect(warnings[0]).toMatch(/not one of the page's links/);
  });

  it("drops exact duplicates but keeps same title elsewhere", () => {
    const { jobs, warnings } = validateListJobs(
      [
        { title: "Software Developer", url: "https://acme.si/careers/1", listedLocation: "Slovenia" },
        { title: "software  developer", url: "https://acme.si/careers/1", listedLocation: "slovenia" },
        { title: "Software Developer", url: "https://acme.si/careers/2", listedLocation: "Serbia" },
      ],
      links,
      careers,
    );
    expect(jobs.map((j) => j.listedLocation)).toEqual(["Slovenia", "Serbia"]);
    expect(warnings).toHaveLength(1);
  });

  it("drops empty titles", () => {
    expect(validateListJobs([{ title: " ", url: null, listedLocation: null }], links, careers).jobs).toEqual([]);
  });
});
