// Re-label open jobs after the classifier changed (CLASSIFIER_VERSION bumped).
//
//   pnpm reclassify               every company
//   pnpm reclassify --slug celtra [--slug teads]
//
// Picks open and stale jobs that were classified (DONE or FAILED) by an older
// classifier version, re-fetches each ad and classifies it again, with the
// same politeness as the daily run (robots.txt, User-Agent, one request at a
// time per host). Same-page (anchor) jobs need their list page, which is
// rendered once per company. If a re-fetch fails, a DONE job keeps its old
// labels and a FAILED job is re-classified from its title.

import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { companiesBySlug, loadEnv, log } from "./config.js";
import { createDb } from "./db.js";
import { CLASSIFIER_VERSION } from "./detail-classify.js";
import { AdFetcher } from "./detail-fetch.js";
import { classifyFromAd, classifyFromTitle, isAnchorJob, type CompanyContext } from "./detail-run.js";
import { renderListPage } from "./render.js";

async function main() {
  const { values } = parseArgs({ options: { slug: { type: "string", multiple: true } } });
  loadEnv();
  const db = createDb();
  const jobs = await db.job.findMany({
    where: {
      status: { not: "CLOSED" },
      detailStatus: { in: ["DONE", "FAILED"] },
      classifierVersion: { gt: 0, lt: CLASSIFIER_VERSION },
      ...(values.slug ? { company: { slug: { in: values.slug } } } : {}),
    },
    select: { id: true, companyId: true, title: true, url: true, listedLocation: true, detailStatus: true, company: { select: { slug: true } } },
    orderBy: { id: "asc" },
  });
  log(`${jobs.length} job(s) classified before version ${CLASSIFIER_VERSION}`);
  if (!jobs.length) return db.$disconnect();

  const slugs = [...new Set(jobs.map((j) => j.company.slug))];
  const companies = await companiesBySlug(slugs);
  const browser = await chromium.launch();
  const fetcher = new AdFetcher(browser);
  const contexts = new Map<string, CompanyContext>();
  const counts = new Map(slugs.map((s) => [s, { redone: 0, fromTitle: 0, kept: 0 }]));
  try {
    for (const company of companies) {
      const ctx: CompanyContext = { company, listPage: null };
      if (jobs.some((j) => j.company.slug === company.slug && isAnchorJob(j, company))) {
        log(`[${company.slug}] rendering the list page for same-page jobs`);
        try {
          ctx.listPage = await renderListPage(browser, company.careersUrl, { ...company, keepOpen: true });
        } catch (err) {
          log(`  FAILED: ${(err as Error).message}`);
        }
        fetcher.throttle.done(company.careersUrl);
      }
      contexts.set(company.slug, ctx);
    }

    for (const job of jobs) {
      const ctx = contexts.get(job.company.slug)!;
      const c = counts.get(job.company.slug)!;
      log(`[${job.company.slug}] ${job.title}  ${job.url}`);
      try {
        const result = await classifyFromAd(db, fetcher, job, ctx);
        await db.job.update({
          where: { id: job.id },
          data: { ...result, detailStatus: "DONE", detailFetchedAt: new Date(), classifierVersion: CLASSIFIER_VERSION },
        });
        log(`    ${result.category}, ${result.seniority}, ${result.workMode}, ${result.countries.join("/")}`);
        c.redone++;
      } catch (err) {
        log(`    FAILED: ${(err as Error).message}`);
        if (job.detailStatus === "DONE") {
          log("    keeping the old classification");
          c.kept++;
          continue;
        }
        try {
          const result = await classifyFromTitle(job);
          await db.job.update({ where: { id: job.id }, data: { ...result, classifierVersion: CLASSIFIER_VERSION } });
          c.fromTitle++;
        } catch (err2) {
          log(`    title-only classification failed too: ${(err2 as Error).message}`);
          c.kept++;
        }
      }
    }

    const width = Math.max(...slugs.map((s) => s.length), 4);
    for (const [slug, c] of counts) {
      console.log(`${slug.padEnd(width)}  reclassified ${c.redone}  from title ${c.fromTitle}  kept old ${c.kept}`);
    }
    if ([...counts.values()].some((c) => c.kept)) process.exitCode = 1;
  } finally {
    for (const ctx of contexts.values()) await ctx.listPage?.close();
    await fetcher.close();
    await browser.close();
    await db.$disconnect();
  }
}

await main();
