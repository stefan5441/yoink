// Extraction eval: runs LLM extraction on the frozen fixtures in
// eval/fixtures/<slug>.txt and compares the result with hand-labeled jobs in
// eval/expected/<slug>.json. It never reads scraper/fixtures/, which
// pnpm extract overwrites; add new eval cases with pnpm eval:add <slug>.
//
//   pnpm eval            all companies that have an expected file
//   pnpm eval celtra     just these slugs
//
// Labels still set to "TODO" are skipped and counted as unlabeled. A job whose
// title is still "TODO" (the eval:add template) is ignored entirely.

import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import {
  SCRAPER_DIR,
  extractJobs,
  loadCompanies,
  loadEnv,
  parseFixture,
  type OutputJob,
} from "./extract.js";
import { CATEGORIES, normalizeTitle, type Category } from "./taxonomy.js";

const EXPECTED_DIR = path.join(SCRAPER_DIR, "eval", "expected");
const EVAL_FIXTURES_DIR = path.join(SCRAPER_DIR, "eval", "fixtures");
const TODO = "TODO";

type Todo = typeof TODO;
type ExpectedJob = {
  title: string;
  url: string | null;
  category: Category | Todo;
  seniority: string;
  workMode: string;
  city: string | null;
  countries: string[] | Todo;
  locationInferred: boolean | Todo;
};
type ExpectedFile = { slug: string; jobs: ExpectedJob[] };

const FIELDS = ["url", "group", "category", "seniority", "workMode", "city", "countries", "locationInferred"] as const;
type Field = (typeof FIELDS)[number];

function normUrl(u: string | null | undefined): string {
  if (!u) return "";
  try {
    const url = new URL(u);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    return `${host}${url.pathname.replace(/\/+$/, "")}${url.search}${url.hash}`;
  } catch {
    return u.trim();
  }
}

function normCity(c: string | null | undefined): string {
  return (c ?? "").trim().toLowerCase();
}

/** Returns [expected, actual] for a field, or null if the label is still TODO. */
function fieldValues(field: Field, exp: ExpectedJob, act: OutputJob): [string, string] | null {
  switch (field) {
    case "url":
      return exp.url === TODO ? null : [normUrl(exp.url), normUrl(act.url)];
    case "group":
      return exp.category === TODO ? null : [CATEGORIES[exp.category]?.group ?? `?${exp.category}`, act.group];
    case "category":
      return exp.category === TODO ? null : [exp.category, act.category];
    case "seniority":
      return exp.seniority === TODO ? null : [exp.seniority, act.seniority];
    case "workMode":
      return exp.workMode === TODO ? null : [exp.workMode, act.workMode];
    case "city":
      return exp.city === TODO ? null : [normCity(exp.city), normCity(act.city)];
    case "countries":
      return exp.countries === TODO
        ? null
        : [[...exp.countries].map((c) => c.toUpperCase()).sort().join(","), [...act.countries].sort().join(",")];
    case "locationInferred":
      return exp.locationInferred === TODO ? null : [String(exp.locationInferred), String(act.locationInferred)];
  }
}

/** Pair expected and extracted jobs: same title (and same URL when both have one) first, then same title. */
function matchJobs(expected: ExpectedJob[], actual: OutputJob[]) {
  const used = new Set<number>();
  const pairs: [ExpectedJob, OutputJob][] = [];
  const missing: ExpectedJob[] = [];
  const pending: ExpectedJob[] = [];
  for (const exp of expected) {
    const i = actual.findIndex(
      (a, idx) =>
        !used.has(idx) &&
        normalizeTitle(a.title) === normalizeTitle(exp.title) &&
        exp.url !== null &&
        exp.url !== TODO &&
        normUrl(a.url) === normUrl(exp.url),
    );
    if (i >= 0) {
      used.add(i);
      pairs.push([exp, actual[i]]);
    } else pending.push(exp);
  }
  for (const exp of pending) {
    const i = actual.findIndex((a, idx) => !used.has(idx) && normalizeTitle(a.title) === normalizeTitle(exp.title));
    if (i >= 0) {
      used.add(i);
      pairs.push([exp, actual[i]]);
    } else missing.push(exp);
  }
  const extra = actual.filter((_, idx) => !used.has(idx));
  return { pairs, missing, extra };
}

const pct = (n: number, d: number) => (d === 0 ? "   -" : `${((100 * n) / d).toFixed(0).padStart(3)}%`);

async function main() {
  loadEnv();
  const companies = new Map((await loadCompanies()).map((c) => [c.slug, c]));
  const available = (await readdir(EXPECTED_DIR)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5));
  const slugs = process.argv.slice(2).length ? process.argv.slice(2) : available;

  const totals = Object.fromEntries(FIELDS.map((f) => [f, { correct: 0, labeled: 0, unlabeled: 0 }])) as Record<
    Field,
    { correct: number; labeled: number; unlabeled: number }
  >;
  let expectedCount = 0;
  let extractedCount = 0;
  let matchedCount = 0;

  for (const slug of slugs) {
    const company = companies.get(slug);
    if (!company) {
      console.log(`[${slug}] unknown slug, skipped`);
      continue;
    }
    let expected: ExpectedFile;
    let fixtureRaw: string;
    try {
      expected = JSON.parse(await readFile(path.join(EXPECTED_DIR, `${slug}.json`), "utf8"));
      expected.jobs = expected.jobs.filter((j) => j.title !== TODO);
      fixtureRaw = await readFile(path.join(EVAL_FIXTURES_DIR, `${slug}.txt`), "utf8");
    } catch (err) {
      console.log(`[${slug}] skipped: ${(err as Error).message}`);
      continue;
    }
    if (expected.jobs.length === 0) {
      console.log(`[${slug}] skipped: no jobs listed in the expected file yet`);
      continue;
    }

    console.error(`[${slug}] extracting from eval fixture`);
    const { jobs: actual } = await extractJobs(company, parseFixture(fixtureRaw));
    const { pairs, missing, extra } = matchJobs(expected.jobs, actual);
    expectedCount += expected.jobs.length;
    extractedCount += actual.length;
    matchedCount += pairs.length;

    console.log(`\n[${slug}] expected ${expected.jobs.length}, extracted ${actual.length}, matched ${pairs.length}`);
    for (const m of missing) console.log(`  missing: ${m.title}`);
    for (const e of extra) console.log(`  extra:   ${e.title}`);
    for (const [exp, act] of pairs) {
      for (const field of FIELDS) {
        const values = fieldValues(field, exp, act);
        if (!values) {
          totals[field].unlabeled++;
          continue;
        }
        totals[field].labeled++;
        if (values[0] === values[1]) totals[field].correct++;
        else console.log(`  ${field.padEnd(16)} ${exp.title}: expected "${values[0]}", got "${values[1]}"`);
      }
    }
  }

  console.log("\nField             correct / labeled   accuracy   unlabeled");
  for (const field of FIELDS) {
    const t = totals[field];
    console.log(
      `${field.padEnd(17)} ${String(t.correct).padStart(7)} / ${String(t.labeled).padEnd(7)}   ${pct(t.correct, t.labeled)}       ${t.unlabeled}`,
    );
  }
  console.log(
    `\nJobs: ${matchedCount} matched of ${expectedCount} expected (recall ${pct(matchedCount, expectedCount).trim()}), ` +
      `${extractedCount} extracted (precision ${pct(matchedCount, extractedCount).trim()})`,
  );
}

await main();
