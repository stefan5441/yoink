import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fingerprintJobs, jobKey, normalizeUrl } from "./fingerprint.js";

const careers = "https://acme.si/careers";

describe("normalizeUrl", () => {
  it("lowercases the host and drops www, the scheme and a trailing slash", () => {
    expect(normalizeUrl("https://WWW.Acme.SI/Careers/Job-1/")).toBe("acme.si/Careers/Job-1");
    expect(normalizeUrl("http://acme.si/careers/job-1")).toBe("acme.si/careers/job-1");
  });

  it("drops tracking parameters but keeps other query parameters", () => {
    expect(normalizeUrl("https://acme.si/jobs?id=7&utm_source=li&utm_medium=x&gclid=1&fbclid=2")).toBe("acme.si/jobs?id=7");
  });

  it("keeps the fragment", () => {
    expect(normalizeUrl("https://celtra.com/careers/openings/#op-708979-devops-engineer-")).toBe(
      "celtra.com/careers/openings#op-708979-devops-engineer-",
    );
  });
});

describe("jobKey", () => {
  it("normalizes title and location", () => {
    expect(jobKey("  Senior   Developer ", " Ljubljana,  Slovenia")).toBe(jobKey("senior developer", "ljubljana, slovenia"));
    expect(jobKey("Developer", null)).toBe(jobKey("Developer", ""));
  });
});

describe("fingerprintJobs", () => {
  const fp = (jobs: { title: string; url: string; listedLocation?: string | null }[], slug = "acme") =>
    fingerprintJobs(slug, careers, jobs.map((j) => ({ listedLocation: null, ...j })));

  it("is stable across whitespace, case, tracking params and www", () => {
    const [a] = fp([{ title: "Frontend Developer", url: "https://acme.si/careers/1", listedLocation: "Ljubljana" }]);
    const [b] = fp([{ title: " frontend  developer", url: "https://www.acme.si/careers/1/?utm_source=x", listedLocation: "LJUBLJANA" }]);
    expect(a).toBe(b);
  });

  it("differs by company, title and job-specific url", () => {
    const base = { title: "Dev", url: "https://acme.si/careers/1", listedLocation: "Ljubljana" };
    const [a] = fp([base]);
    expect(fp([base], "other")[0]).not.toBe(a);
    expect(fp([{ ...base, title: "Dev 2" }])[0]).not.toBe(a);
    expect(fp([{ ...base, url: "https://acme.si/careers/2" }])[0]).not.toBe(a);
  });

  it("ignores the location when the url is job-specific", () => {
    const base = { title: "Dev", url: "https://acme.si/careers/1", listedLocation: "Ljubljana" };
    const [a] = fp([base]);
    expect(fp([{ ...base, listedLocation: "Ljubljana, Slovenia" }])[0]).toBe(a);
    expect(fp([{ ...base, listedLocation: null }])[0]).toBe(a);
  });

  it("uses the location when there is no job-specific url", () => {
    const [a] = fp([{ title: "Dev", url: careers, listedLocation: "Ljubljana" }]);
    expect(fp([{ title: "Dev", url: careers, listedLocation: "Maribor" }])[0]).not.toBe(a);
  });

  it("keeps the earlier formula when there is no job-specific url", () => {
    const old = createHash("sha256").update(["acme", jobKey("Dev", "Ljubljana"), ""].join("\n")).digest("hex").slice(0, 32);
    expect(fp([{ title: "Dev", url: careers, listedLocation: "Ljubljana" }])[0]).toBe(old);
  });

  it("ignores the url when it is the careers page", () => {
    const [a] = fp([{ title: "Dev", url: careers }]);
    const [b] = fp([{ title: "Dev", url: "https://acme.si/careers/" }]);
    const [c] = fp([{ title: "Dev", url: "https://acme.si/careers/9" }]);
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("ignores the url when another job on the page shares it", () => {
    const shared = "https://acme.si/careers/apply";
    const [a] = fp([
      { title: "Dev", url: shared },
      { title: "QA", url: shared },
    ]);
    const [b] = fp([{ title: "Dev", url: careers }]);
    expect(a).toBe(b);
  });
});
