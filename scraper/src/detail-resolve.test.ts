import { describe, expect, it } from "vitest";
import { adSource, checkSummary, finalizeDetail, type DetailClassification } from "./detail-resolve.js";

describe("adSource", () => {
  const careers = "https://celtra.com/careers/openings/";
  it.each([
    ["https://celtra.com/careers/openings/#op-708979-devops-engineer-", "anchor"],
    ["https://celtra.com/careers/openings#op-1", "anchor"],
    ["https://celtra.com/careers/openings/#", "page"],
    ["https://celtra.com/careers/other/#op-1", "page"],
    ["https://celtra.com/files/Job%20Ad.PDF", "pdf"],
    ["https://job-boards.eu.greenhouse.io/teads1/jobs/5036258101", "page"],
  ])("%s -> %s", (url, expected) => {
    expect(adSource(url, careers)).toBe(expected);
  });
});

describe("checkSummary", () => {
  it("keeps a short summary, collapsing whitespace", () => {
    expect(checkSummary("  Builds  Kubernetes platform tooling.  ")).toEqual({ summary: "Builds Kubernetes platform tooling." });
  });
  it("warns but keeps a summary over 15 words", () => {
    const r = checkSummary(Array(16).fill("word").join(" "));
    expect(r.summary).not.toBeNull();
    expect(r.warning).toMatch(/16 words/);
  });
  it.each(["Contact jobs@acme.si for details", "Call +386 1 234 5678 to apply"])("drops contact details: %s", (s) => {
    expect(checkSummary(s).summary).toBeNull();
  });
});

describe("finalizeDetail", () => {
  const base: DetailClassification = {
    category: "devops",
    seniority: "mid",
    workMode: "hybrid",
    location: null,
    listedLocationParsed: null,
    summary: "Runs cloud infrastructure.",
  };

  it("derives the group from the category", () => {
    expect(finalizeDetail(base).result.group).toBe("engineering");
    expect(finalizeDetail({ ...base, category: "ux_ui" }).result.group).toBe("design");
  });

  it("prefers the ad's location over the listed one", () => {
    const { result } = finalizeDetail({
      ...base,
      location: { city: "Maribor", countries: ["si"] },
      listedLocationParsed: { city: "Ljubljana", countries: ["SI"] },
    });
    expect(result).toMatchObject({ city: "Maribor", countries: ["SI"], locationInferred: false, inSlovenia: true });
  });

  it("falls back to the listed location when the ad gives none", () => {
    const { result } = finalizeDetail({ ...base, location: { city: null, countries: [] }, listedLocationParsed: { city: "Zagreb", countries: ["HR"] } });
    expect(result).toMatchObject({ city: "Zagreb", countries: ["HR"], locationInferred: false, inSlovenia: false });
  });

  it("infers Slovenia without a city when neither gives a location", () => {
    const { result } = finalizeDetail(base);
    expect(result).toMatchObject({ city: null, countries: ["SI"], locationInferred: true, inSlovenia: true });
  });
});
