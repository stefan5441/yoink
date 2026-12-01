// Detail stage (Phase 1b): classify each job from its own ad.
//
//   pnpm scrape:detail <slug...> [--limit N]  list stage, then fetch and classify each job's ad
//   pnpm scrape:detail <slug...> --fetch-only  list stage, then fetch and save the ads only
//   pnpm scrape:detail <slug...> --from-fixture  saved list and detail fixtures only, no site request
//
// Jobs whose listedLocation is clearly outside Slovenia are skipped. --limit N
// processes the first N remaining jobs. Ad text goes to
// fixtures/detail/<slug>/<hash of url>.txt. One JSON object per job on stdout;
// logs and per-job failures on stderr.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser, type Page } from "playwright";
import { REPO_DIR, companiesBySlug, listFixturePath, loadEnv, log, type Company } from "./config.js";
import { classifyJob } from "./detail-classify.js";
import { AdFetcher } from "./detail-fetch.js";
import { detailFixturePath, formatDetailFixture, parseDetailFixture, type DetailFixture } from "./detail-fixture.js";
import { adSource, finalizeDetail } from "./detail-resolve.js";
import { findJobs } from "./list-extract.js";
import { formatListFixture, parseListFixture, type ListFixture } from "./list-fixture.js";
import type { ListedJob } from "./list-validate.js";
import { isListedOutsideSlovenia } from "./location-skip.js";
import { renderListPage, type OpenListPage } from "./render.js";

type Options = { limit: number; fetchOnly: boolean; fromFixture: boolean };

/** List stage: render (keeping the page open for anchor jobs) or load the saved fixture. */
async function listStage(
  company: Company,
  fetcher: AdFetcher | null,
  browser: Browser | null,
): Promise<{ jobs: ListedJob[]; listPage: OpenListPage | null }> {
  const { slug } = company;
  let fixture: ListFixture;
  let listPage: OpenListPage | null = null;
  if (browser && fetcher) {
    listPage = await renderListPage(browser, company.careersUrl, { ...company, keepOpen: true });
    fetcher.throttle.done(company.careersUrl);
    fixture = { slug, url: company.careersUrl, fetchedAt: new Date().toISOString(), text: listPage.text, links: listPage.links };
    await mkdir(path.dirname(listFixturePath(slug)), { recursive: true });
    await writeFile(listFixturePath(slug), formatListFixture(fixture));
    log(`  saved ${path.relative(REPO_DIR, listFixturePath(slug))} (${fixture.text.length} chars, ${fixture.links.length} links)`);
  } else {
    fixture = parseListFixture(await readFile(listFixturePath(slug), "utf8"));
    log(`  loaded list fixture from ${fixture.fetchedAt}`);
  }
  try {
    const { jobs, warnings } = await findJobs(company, fixture);
    for (const w of warnings) log(`  warn: ${w}`);
    log(`  found ${jobs.length} job(s)`);
    return { jobs, listPage };
  } catch (err) {
    await listPage?.close();
    throw err;
  }
}

/** Gets the ad text live (and saves it) or from the saved detail fixture. */
async function adText(
  company: Company,
  job: ListedJob,
  fetcher: AdFetcher | null,
  anchor: { listPage: Page | null; otherUrls: readonly string[] },
): Promise<DetailFixture> {
  const file = detailFixturePath(company.slug, job.url);
  if (!fetcher) {
    let raw: string;
    try {
      raw = await readFile(file, "utf8");
    } catch {
      throw new Error(`no detail fixture at ${path.relative(REPO_DIR, file)}`);
    }
    return parseDetailFixture(raw);
  }
  const { text, source } = await fetcher.fetch(job.url, job.title, adSource(job.url, company.careersUrl), anchor);
  const fixture: DetailFixture = {
    title: job.title,
    url: job.url,
    listedLocation: job.listedLocation,
    source,
    fetchedAt: new Date().toISOString(),
    text,
  };
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, formatDetailFixture(fixture));
  log(`    saved ${path.relative(REPO_DIR, file)} (${source}, ${text.length} chars)`);
  return fixture;
}

async function processCompany(
  company: Company,
  opts: Options,
  fetcher: AdFetcher | null,
  browser: Browser | null,
): Promise<number> {
  const { slug } = company;
  const { jobs, listPage } = await listStage(company, fetcher, browser);
  let failed = 0;
  try {
    const kept = jobs.filter((job) => {
      if (!isListedOutsideSlovenia(job.listedLocation)) return true;
      log(`  skipped (outside Slovenia): ${job.title} — ${job.listedLocation}`);
      return false;
    });
    const todo = kept.slice(0, opts.limit);
    if (todo.length < kept.length) log(`  --limit ${opts.limit}: processing ${todo.length} of ${kept.length} job(s)`);
    for (const job of todo) {
      log(`  ${job.title}  ${job.url}`);
      try {
        const otherUrls = jobs.filter((j) => j !== job).map((j) => j.url);
        const ad = await adText(company, job, fetcher, { listPage: listPage?.page ?? null, otherUrls });
        if (opts.fetchOnly) continue;
        const classification = await classifyJob({ title: job.title, listedLocation: job.listedLocation, adText: ad.text });
        const { result, warnings } = finalizeDetail(classification);
        for (const w of warnings) log(`    warn: ${w}`);
        console.log(JSON.stringify({ title: job.title, url: job.url, ...result }, null, 2));
      } catch (err) {
        failed++;
        log(`  [${slug}] FAILED ${job.title}: ${(err as Error).message}`);
      }
    }
  } finally {
    await listPage?.close();
  }
  return failed;
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      limit: { type: "string" },
      "fetch-only": { type: "boolean", default: false },
      "from-fixture": { type: "boolean", default: false },
    },
  });
  const limit = values.limit === undefined ? Infinity : Number(values.limit);
  const opts: Options = { limit, fetchOnly: values["fetch-only"], fromFixture: values["from-fixture"] };
  if (positionals.length === 0 || (opts.fetchOnly && opts.fromFixture) || !(limit >= 1) || (limit !== Infinity && !Number.isInteger(limit))) {
    log("usage: pnpm scrape:detail <slug...> [--limit N] [--fetch-only | --from-fixture]");
    process.exit(2);
  }

  loadEnv();
  const companies = await companiesBySlug(positionals);
  const browser = opts.fromFixture ? null : await chromium.launch();
  const fetcher = browser ? new AdFetcher(browser) : null;
  try {
    for (const company of companies) {
      log(`[${company.slug}] ${company.careersUrl}`);
      if (!company.enabled) log("  note: company is disabled in companies.yaml");
      try {
        if ((await processCompany(company, opts, fetcher, browser)) > 0) process.exitCode = 1;
      } catch (err) {
        log(`  [${company.slug}] FAILED: ${(err as Error).message}`);
        process.exitCode = 1;
      }
    }
  } finally {
    await fetcher?.close();
    await browser?.close();
  }
}

await main();
