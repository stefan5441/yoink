// List stage (Phase 1a): find the jobs on careers pages.
//
//   pnpm scrape:list <slug...>                 render, save fixture, find jobs
//   pnpm scrape:list <slug...> --fetch-only    render and save fixture only
//   pnpm scrape:list <slug...> --from-fixture  find jobs in the saved fixture, no site request
//   pnpm scrape:list --all [...]               every enabled company
//
// Fixtures go to fixtures/list/<slug>.txt. Jobs are printed as JSON on stdout;
// logs go to stderr.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { REPO_DIR, companiesBySlug, listFixturePath, loadCompanies, loadEnv, log } from "./config.js";
import { findJobs } from "./list-extract.js";
import { formatListFixture, parseListFixture, type ListFixture } from "./list-fixture.js";
import { renderListPage } from "./render.js";

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      all: { type: "boolean", default: false },
      "fetch-only": { type: "boolean", default: false },
      "from-fixture": { type: "boolean", default: false },
    },
  });
  const fetchOnly = values["fetch-only"];
  const fromFixture = values["from-fixture"];
  if ((positionals.length === 0) === !values.all || (fetchOnly && fromFixture)) {
    log("usage: pnpm scrape:list (<slug...> | --all) [--fetch-only | --from-fixture]");
    process.exit(2);
  }

  loadEnv();
  const companies = values.all
    ? (await loadCompanies()).filter((c) => c.enabled)
    : await companiesBySlug(positionals);

  const browser = fromFixture ? null : await chromium.launch();
  try {
    for (const company of companies) {
      const { slug } = company;
      log(`[${slug}] ${company.careersUrl}`);
      try {
        if (!company.enabled) log("  note: company is disabled in companies.yaml");
        let fixture: ListFixture;
        if (browser) {
          const { text, links } = await renderListPage(browser, company.careersUrl, company.maxPages);
          fixture = { slug, url: company.careersUrl, fetchedAt: new Date().toISOString(), text, links };
          await mkdir(path.dirname(listFixturePath(slug)), { recursive: true });
          await writeFile(listFixturePath(slug), formatListFixture(fixture));
          log(`  saved ${path.relative(REPO_DIR, listFixturePath(slug))} (${text.length} chars, ${links.length} links)`);
        } else {
          fixture = parseListFixture(await readFile(listFixturePath(slug), "utf8"));
          log(`  loaded fixture from ${fixture.fetchedAt}`);
        }
        if (fetchOnly) continue;
        const { jobs, warnings } = await findJobs(company, fixture);
        for (const w of warnings) log(`  warn: ${w}`);
        log(`  found ${jobs.length} job(s)`);
        console.log(JSON.stringify({ slug, jobCount: jobs.length, jobs, warnings }, null, 2));
      } catch (err) {
        log(`  FAILED: ${(err as Error).message}`);
        process.exitCode = 1;
      }
    }
  } finally {
    await browser?.close();
  }
}

await main();
