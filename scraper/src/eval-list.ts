// List-stage eval: runs job finding on the frozen fixtures in
// eval/list/<slug>.txt and compares the result with the hand-labeled
// eval/list/<slug>.expected.json. Never reads fixtures/, which scrape runs
// overwrite; add companies with pnpm eval:add list <slug>.
//
//   pnpm eval:list           every company with an expected file
//   pnpm eval:list celtra    just these slugs
//
// Measures recall (every real job found), precision (no fake jobs), and, for
// matched jobs, correct URLs and listed locations. A job whose title is still
// "TODO" (the eval:add template) is ignored; a field left as "TODO" isn't scored.

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { EVAL_DIR, loadCompanies, loadEnv, log } from "./config.js";
import { TODO, matchListJobs, normLocation, normUrl, type ExpectedListJob } from "./eval-list-match.js";
import { findJobs } from "./list-extract.js";
import { parseListFixture } from "./list-fixture.js";

const LIST_DIR = path.join(EVAL_DIR, "list");
const EXPECTED_SUFFIX = ".expected.json";

type Score = { correct: number; labeled: number };
const pct = (n: number, d: number) => (d === 0 ? "-" : `${((100 * n) / d).toFixed(0)}%`);

async function main() {
  loadEnv();
  const companies = new Map((await loadCompanies()).map((c) => [c.slug, c]));
  const available = (await readdir(LIST_DIR).catch(() => []))
    .filter((f) => f.endsWith(EXPECTED_SUFFIX))
    .map((f) => f.slice(0, -EXPECTED_SUFFIX.length))
    .sort();
  const slugs = process.argv.slice(2).length ? process.argv.slice(2) : available;
  if (slugs.length === 0) {
    console.log("No labeled companies yet. Add one with pnpm eval:add list <slug>.");
    return;
  }

  let expectedCount = 0;
  let foundCount = 0;
  let matchedCount = 0;
  const urls: Score = { correct: 0, labeled: 0 };
  const locations: Score = { correct: 0, labeled: 0 };
  const evaluated: string[] = [];

  for (const slug of slugs) {
    const company = companies.get(slug);
    if (!company) {
      console.log(`[${slug}] unknown slug, skipped`);
      continue;
    }
    let expected: ExpectedListJob[];
    let fixtureRaw: string;
    try {
      const file = JSON.parse(await readFile(path.join(LIST_DIR, `${slug}${EXPECTED_SUFFIX}`), "utf8"));
      const all: ExpectedListJob[] = file.jobs;
      if (all.length > 0 && all.every((j) => j.title === TODO)) {
        console.log(`[${slug}] skipped: not labeled yet`);
        continue;
      }
      expected = all.filter((j) => j.title !== TODO);
      fixtureRaw = await readFile(path.join(LIST_DIR, `${slug}.txt`), "utf8");
    } catch (err) {
      console.log(`[${slug}] skipped: ${(err as Error).message}`);
      continue;
    }

    log(`[${slug}] finding jobs in the eval fixture`);
    const { jobs: found } = await findJobs(company, parseListFixture(fixtureRaw));
    const { pairs, missing, extra } = matchListJobs(expected, found);
    evaluated.push(slug);
    expectedCount += expected.length;
    foundCount += found.length;
    matchedCount += pairs.length;

    console.log(`\n[${slug}] expected ${expected.length}, found ${found.length}, matched ${pairs.length}`);
    for (const m of missing) console.log(`  missing:  ${m.title}${m.listedLocation && m.listedLocation !== TODO ? ` (${m.listedLocation})` : ""}`);
    for (const e of extra) console.log(`  extra:    ${e.title}${e.listedLocation ? ` (${e.listedLocation})` : ""}`);
    for (const [exp, act] of pairs) {
      if (exp.url !== TODO) {
        urls.labeled++;
        // An expected null url means the job has no own link: the careers page is right.
        const want = normUrl(exp.url ?? company.careersUrl);
        if (want === normUrl(act.url)) urls.correct++;
        else console.log(`  url:      ${exp.title}: expected ${exp.url ?? "(careers page)"}, got ${act.url}`);
      }
      if (exp.listedLocation !== TODO) {
        locations.labeled++;
        if (normLocation(exp.listedLocation) === normLocation(act.listedLocation)) locations.correct++;
        else console.log(`  location: ${exp.title}: expected ${JSON.stringify(exp.listedLocation)}, got ${JSON.stringify(act.listedLocation)}`);
      }
    }
  }

  if (evaluated.length === 0) return;
  console.log(`\n${evaluated.length} companies: ${evaluated.join(", ")}`);
  console.log(`Recall     ${pct(matchedCount, expectedCount).padStart(4)}  (${matchedCount} of ${expectedCount} expected jobs found)`);
  console.log(`Precision  ${pct(matchedCount, foundCount).padStart(4)}  (${matchedCount} of ${foundCount} found jobs are real)`);
  console.log(`URLs       ${pct(urls.correct, urls.labeled).padStart(4)}  (${urls.correct} of ${urls.labeled} matched jobs)`);
  console.log(`Locations  ${pct(locations.correct, locations.labeled).padStart(4)}  (${locations.correct} of ${locations.labeled} matched jobs)`);
}

await main();
