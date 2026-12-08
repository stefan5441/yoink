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
  it.each([
    ["Builds APIs.</br>Runs the platform.", "Builds APIs. Runs the platform."],
    ["Builds APIs.<br/>Runs the platform.", "Builds APIs. Runs the platform."],
    ["Builds <b>Kubernetes</b> tooling.", "Builds Kubernetes tooling."],
    ["Sales &amp; marketing for B2B&nbsp;SaaS.", "Sales & marketing for B2B SaaS."],
  ])("strips HTML: %s", (input, expected) => {
    expect(checkSummary(input)).toEqual({ summary: expected });
  });
  it("drops a summary that is only tags", () => {
    expect(checkSummary("<br></br>")).toEqual({ summary: null, warning: "empty summary" });
  });
  it("leaves a bare < alone", () => {
    expect(checkSummary("Keeps p95 latency < 100 ms.").summary).toBe("Keeps p95 latency < 100 ms.");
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
      location: { cities: ["Maribor"], countries: ["si"] },
      listedLocationParsed: { cities: ["Ljubljana"], countries: ["SI"] },
    });
    expect(result).toMatchObject({ cities: ["Maribor"], countries: ["SI"], locationInferred: false, inSlovenia: true });
  });

  it("falls back to the listed location when the ad gives none", () => {
    const { result } = finalizeDetail({ ...base, location: { cities: [], countries: [] }, listedLocationParsed: { cities: ["Zagreb"], countries: ["HR"] } });
    expect(result).toMatchObject({ cities: ["Zagreb"], countries: ["HR"], locationInferred: false, inSlovenia: false });
  });

  it("keeps every city of a multi-city ad", () => {
    const { result } = finalizeDetail({ ...base, location: { cities: ["Ljubljana", "Maribor"], countries: ["SI"] } });
    expect(result).toMatchObject({ cities: ["Ljubljana", "Maribor"], countries: ["SI"], locationInferred: false });
  });

  it("treats a listed region as explicit, never inferring Slovenia (APAC, Remote)", () => {
    const { result } = finalizeDetail({ ...base, listedLocationParsed: { cities: [], countries: ["APAC"] } });
    expect(result).toMatchObject({ cities: [], countries: ["APAC"], locationInferred: false, inSlovenia: false });
  });

  it("picks up a region the model put among the cities", () => {
    const { result } = finalizeDetail({ ...base, listedLocationParsed: { cities: ["APAC"], countries: [] } });
    expect(result).toMatchObject({ cities: [], countries: ["APAC"], locationInferred: false, inSlovenia: false });
  });

  it("infers Slovenia without cities when neither gives a location", () => {
    const { result } = finalizeDetail(base);
    expect(result).toMatchObject({ cities: [], countries: ["SI"], locationInferred: true, inSlovenia: true });
  });
});
