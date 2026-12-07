import { describe, expect, it } from "vitest";
import { failingForDays, runAlerts, summaryMarkdown, type CompanyReport, type PastRun } from "./run-report.js";

const stats = { seen: 0, new: 0, reopened: 0, urlChanged: 0, closed: 0 };
const report = (slug: string, over: Partial<CompanyReport> = {}): CompanyReport => ({
  slug,
  status: "updated",
  found: 3,
  stats,
  details: { done: 0, failed: 0 },
  ...over,
});
const run = (slug: string, iso: string, status: string): PastRun => ({ slug, startedAt: new Date(iso), status });

describe("failingForDays", () => {
  it("flags a company whose last run failed on each of its 3 latest days", () => {
    const history = [
      run("a", "2026-11-29T04:00:00Z", "failed"),
      run("a", "2026-11-30T04:00:00Z", "failed"),
      run("a", "2026-12-01T04:00:00Z", "failed"),
      run("b", "2026-11-30T04:00:00Z", "failed"),
      run("b", "2026-12-01T04:00:00Z", "failed"),
    ];
    expect(failingForDays(history)).toEqual(["a"]);
  });

  it("counts only the last run of each day", () => {
    const history = [
      run("a", "2026-11-29T04:00:00Z", "failed"),
      run("a", "2026-11-30T04:00:00Z", "failed"),
      run("a", "2026-11-30T09:00:00Z", "updated"),
      run("a", "2026-12-01T04:00:00Z", "failed"),
      run("a", "2026-12-01T05:00:00Z", "failed"),
    ];
    expect(failingForDays(history)).toEqual([]);
  });

  it("ignores older failures once a recent day succeeded", () => {
    const history = ["2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30"].map((d) => run("a", `${d}T04:00:00Z`, "failed"));
    history.push(run("a", "2026-12-01T04:00:00Z", "unchanged"));
    expect(failingForDays(history)).toEqual([]);
  });
});

describe("runAlerts", () => {
  it("is quiet for a healthy run", () => {
    const companies = Array.from({ length: 10 }, (_, i) => report(`c${i}`, { details: { done: 4, failed: 1 } }));
    companies[0] = report("c0", { status: "failed" }); // 10%, not more
    expect(runAlerts(companies, [])).toEqual([]);
  });

  it("fires when more than 10% of companies failed", () => {
    const companies = [report("a", { status: "failed" }), ...Array.from({ length: 8 }, (_, i) => report(`c${i}`))];
    expect(runAlerts(companies, [])).toEqual(["1 of 9 companies failed (11%, limit 10%)"]);
  });

  it("fires when at least 3 detail fetches failed and they're more than 20%", () => {
    const companies = [report("a", { details: { done: 3, failed: 2 } }), report("b", { details: { done: 0, failed: 1 } })];
    expect(runAlerts(companies, [])).toEqual(["3 of 6 detail fetches failed (50%, limit 20% and at least 3)"]);
  });

  it("is quiet when fewer than 3 detail fetches failed, whatever the share", () => {
    expect(runAlerts([report("a", { details: { done: 3, failed: 1 } })], [])).toEqual([]); // 25%
    expect(runAlerts([report("a", { details: { done: 0, failed: 2 } })], [])).toEqual([]); // 100%
  });

  it("is quiet when 3 or more failed but not more than 20%", () => {
    expect(runAlerts([report("a", { details: { done: 12, failed: 3 } })], [])).toEqual([]); // exactly 20%
  });

  it("fires for a company failing 3 days in a row", () => {
    const history = ["2026-11-29", "2026-11-30", "2026-12-01"].map((d) => run("a", `${d}T04:00:00Z`, "failed"));
    expect(runAlerts([], history)).toEqual(["Failed 3 days in a row: a"]);
  });
});

describe("summaryMarkdown", () => {
  it("has totals, alerts and one escaped row per company", () => {
    const md = summaryMarkdown(
      [report("a", { stats: { ...stats, new: 2 }, details: { done: 2, failed: 0 } }), report("b", { status: "failed", found: 0, error: "x | y\nz" })],
      ["something"],
    );
    expect(md).toContain("**2** companies checked: 0 unchanged, 1 updated, 1 failed, 0 empty. **2** new jobs, **0** closed.");
    expect(md).toContain("- something");
    expect(md).toContain("| a | updated | 3 | 2 | 0 | 0 | 0 | 2 | 0 |  |");
    expect(md).toContain("| b | failed | 0 | 0 | 0 | 0 | 0 | 0 | 0 | x \\| y z |");
  });
});
