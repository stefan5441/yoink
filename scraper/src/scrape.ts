// The daily run (design.md, Scraping pipeline), writing to the database.
//
//   pnpm scrape               every enabled company in companies.yaml
//   pnpm scrape <slug...>     only these companies
//
// List stage for each company, then the detail stage for their pending jobs.
// One summary line per company on stdout; logs on stderr. Exit code 1 when an
// alert rule fires (run-report.ts). With GITHUB_STEP_SUMMARY set, the summary
// is also written there as Markdown.

import { appendFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { companiesBySlug, loadCompanies, loadEnv, log } from "./config.js";
import { createDb } from "./db.js";
import { AdFetcher } from "./detail-fetch.js";
import { runDetailStage, type CompanyContext, type DetailCounts } from "./detail-run.js";
import { runListStage, syncCompanies, type ListRunResult } from "./list-run.js";
import { revalidateSite } from "./revalidate.js";
import { runAlerts, summaryMarkdown, type CompanyReport } from "./run-report.js";

/** ScrapeRuns per company loaded for the "failed N days in a row" rule. */
const HISTORY_RUNS = 10;

function summaryLine(slug: string, run: ListRunResult, details: DetailCounts, width: number): string {
  const parts = [
    slug.padEnd(width),
    run.status.padEnd(9),
    `found ${String(run.found).padStart(3)}`,
    `new ${String(run.stats.new).padStart(3)}`,
    `closed ${String(run.stats.closed).padStart(2)}`,
    `details ${details.done} done / ${details.failed} failed`,
  ];
  if (run.stats.reopened) parts.push(`reopened ${run.stats.reopened}`);
  if (run.stats.urlChanged) parts.push(`url changed ${run.stats.urlChanged}`);
  if (run.error) parts.push(`error: ${run.error}`);
  return parts.join("  ");
}

async function main() {
  const { positionals } = parseArgs({ allowPositionals: true, options: {} });
  loadEnv();
  const all = await loadCompanies();
  const selected = positionals.length ? await companiesBySlug(positionals) : all.filter((c) => c.enabled);
  const companies = selected.filter((c) => {
    if (!c.enabled) log(`[${c.slug}] disabled in companies.yaml, skipped`);
    return c.enabled;
  });

  const db = createDb();
  const browser = await chromium.launch();
  const fetcher = new AdFetcher(browser);
  const contexts = new Map<number, CompanyContext>();
  const runs = new Map<number, ListRunResult>();
  try {
    const ids = await syncCompanies(db, all);

    for (const company of companies) {
      log(`[${company.slug}] ${company.careersUrl}`);
      const id = ids.get(company.slug)!;
      const run = await runListStage(db, browser, company, id);
      fetcher.throttle.done(company.careersUrl);
      runs.set(id, run);
      contexts.set(id, { company, listPage: run.listPage });
    }

    const details = await runDetailStage(db, fetcher, contexts);
    for (const [id, d] of details) {
      if (d.done || d.failed) {
        await db.scrapeRun.update({ where: { id: runs.get(id)!.runId }, data: { detailsDone: d.done, detailsFailed: d.failed } });
      }
    }

    const width = Math.max(...companies.map((c) => c.slug.length), 4);
    for (const [id, ctx] of contexts) console.log(summaryLine(ctx.company.slug, runs.get(id)!, details.get(id)!, width));

    const reports: CompanyReport[] = [...contexts].map(([id, ctx]) => {
      const run = runs.get(id)!;
      return { slug: ctx.company.slug, status: run.status, found: run.found, stats: run.stats, details: details.get(id)!, error: run.error };
    });
    const history = [];
    for (const [id, ctx] of contexts) {
      const past = await db.scrapeRun.findMany({
        where: { companyId: id },
        orderBy: { startedAt: "desc" },
        take: HISTORY_RUNS,
        select: { startedAt: true, status: true },
      });
      history.push(...past.map((r) => ({ slug: ctx.company.slug, ...r })));
    }
    const alerts = runAlerts(reports, history);
    for (const a of alerts) log(`ALERT: ${a}`);
    if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summaryMarkdown(reports, alerts));

    // Even when alerts fire: the database still changed. Never fails the run.
    const revalidateWarning = await revalidateSite(process.env);
    if (revalidateWarning) {
      log(`WARNING: ${revalidateWarning}`);
      if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `\n> ⚠️ ${revalidateWarning}\n`);
    } else {
      log("site revalidated");
    }

    if (alerts.length) process.exitCode = 1;
  } finally {
    for (const ctx of contexts.values()) await ctx.listPage?.close();
    await fetcher.close();
    await browser.close();
    await db.$disconnect();
  }
}

await main();
