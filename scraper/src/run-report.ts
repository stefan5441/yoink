// End-of-run report (design.md, "Monitoring and failure handling"): the alert
// rules that fail the daily workflow, and the Markdown job summary. Pure.

import type { DetailCounts } from "./detail-run.js";
import type { RunStats } from "./lifecycle.js";
import type { RunStatus } from "./list-run.js";

/** A company failing on this many days in a row raises an alert. */
export const FAILED_DAYS_IN_A_ROW = 3;
/** More than this share of companies failing in one run raises an alert. */
export const MAX_FAILED_COMPANY_SHARE = 0.1;
/** More than this share of detail fetches failing in one run raises an alert... */
export const MAX_FAILED_DETAIL_SHARE = 0.2;
/** ...but only when at least this many failed, so 1 of 4 doesn't. */
export const MIN_FAILED_DETAILS = 3;

/** One company's result in this run. */
export type CompanyReport = {
  slug: string;
  status: RunStatus;
  found: number;
  stats: RunStats;
  details: DetailCounts;
  error?: string;
};

/** A recorded ScrapeRun (this run's included). */
export type PastRun = { slug: string; startedAt: Date; status: string };

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Companies whose last run on each of their 3 most recent days (UTC) with a run failed. */
export function failingForDays(history: readonly PastRun[], days = FAILED_DAYS_IN_A_ROW): string[] {
  const lastPerDay = new Map<string, Map<string, PastRun>>(); // slug → day → last run that day
  for (const run of history) {
    const day = run.startedAt.toISOString().slice(0, 10);
    const byDay = lastPerDay.get(run.slug) ?? new Map<string, PastRun>();
    const prev = byDay.get(day);
    if (!prev || run.startedAt > prev.startedAt) byDay.set(day, run);
    lastPerDay.set(run.slug, byDay);
  }
  const failing: string[] = [];
  for (const [slug, byDay] of lastPerDay) {
    const recent = [...byDay.entries()].sort(([a], [b]) => b.localeCompare(a)).slice(0, days);
    if (recent.length === days && recent.every(([, r]) => r.status === "failed")) failing.push(slug);
  }
  return failing.sort();
}

/** The alert rules that fire for this run; empty when the run is healthy. */
export function runAlerts(companies: readonly CompanyReport[], history: readonly PastRun[]): string[] {
  const alerts: string[] = [];

  const stuck = failingForDays(history);
  if (stuck.length) alerts.push(`Failed ${FAILED_DAYS_IN_A_ROW} days in a row: ${stuck.join(", ")}`);

  const failed = companies.filter((c) => c.status === "failed").length;
  if (companies.length && failed / companies.length > MAX_FAILED_COMPANY_SHARE) {
    alerts.push(`${failed} of ${companies.length} companies failed (${pct(failed / companies.length)}, limit ${pct(MAX_FAILED_COMPANY_SHARE)})`);
  }

  const done = companies.reduce((n, c) => n + c.details.done, 0);
  const detailsFailed = companies.reduce((n, c) => n + c.details.failed, 0);
  const fetches = done + detailsFailed;
  if (detailsFailed >= MIN_FAILED_DETAILS && detailsFailed / fetches > MAX_FAILED_DETAIL_SHARE) {
    alerts.push(`${detailsFailed} of ${fetches} detail fetches failed (${pct(detailsFailed / fetches)}, limit ${pct(MAX_FAILED_DETAIL_SHARE)} and at least ${MIN_FAILED_DETAILS})`);
  }
  return alerts;
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

/** The run summary as Markdown, for the GitHub Actions job summary. */
export function summaryMarkdown(companies: readonly CompanyReport[], alerts: readonly string[]): string {
  const count = (s: RunStatus) => companies.filter((c) => c.status === s).length;
  const sum = (f: (c: CompanyReport) => number) => companies.reduce((n, c) => n + f(c), 0);
  const lines = [
    "## Scrape run",
    "",
    `**${companies.length}** companies checked: ${count("unchanged")} unchanged, ${count("updated")} updated, ` +
      `${count("failed")} failed, ${count("empty")} empty. ` +
      `**${sum((c) => c.stats.new)}** new jobs, **${sum((c) => c.stats.closed)}** closed. ` +
      `Details: ${sum((c) => c.details.done)} done, ${sum((c) => c.details.failed)} failed.`,
    "",
  ];
  if (alerts.length) {
    lines.push("### ❌ Alerts", "", ...alerts.map((a) => `- ${a}`), "");
  } else {
    lines.push("No alerts.", "");
  }
  lines.push(
    "| Company | Status | Found | New | Closed | Reopened | URL changed | Details done | Details failed | Error |",
    "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
  );
  for (const c of companies) {
    const n = [c.found, c.stats.new, c.stats.closed, c.stats.reopened, c.stats.urlChanged, c.details.done, c.details.failed];
    lines.push(`| ${c.slug} | ${c.status} | ${n.join(" | ")} | ${cell(c.error ?? "")} |`);
  }
  return lines.join("\n") + "\n";
}
