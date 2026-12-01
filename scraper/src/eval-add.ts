// Adds a company to the extraction eval:
//
//   pnpm eval:add <slug>
//
// Copies the current scraper/fixtures/<slug>.txt into eval/fixtures/ (where it
// stays frozen; pnpm extract never writes there) and creates
// eval/expected/<slug>.json with a TODO job template to fill in by hand.
// Refuses if either file already exists.

import { constants } from "node:fs";
import { access, copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { SCRAPER_DIR, fixturePath, loadCompanies } from "./extract.js";

const EVAL_DIR = path.join(SCRAPER_DIR, "eval");
const TODO = "TODO";

const HELP =
  "List every job on the careers page (title exactly as published, url or null), then replace every TODO. " +
  "category: an id from scraper/src/taxonomy.ts. seniority: student|junior|mid|senior|lead|manager|unspecified. " +
  "workMode: onsite|hybrid|remote|unspecified. city: string or null. countries: e.g. [\"SI\"]. " +
  "locationInferred: true|false. Fields left as TODO are skipped by pnpm eval; jobs whose title is TODO are ignored.";

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

async function main() {
  const [slug, ...rest] = process.argv.slice(2);
  if (!slug || rest.length) {
    console.error("usage: pnpm eval:add <slug>");
    process.exit(1);
  }
  if (!(await loadCompanies()).some((c) => c.slug === slug)) {
    console.error(`unknown slug: ${slug}`);
    process.exit(1);
  }

  const source = fixturePath(slug);
  const fixtureDest = path.join(EVAL_DIR, "fixtures", `${slug}.txt`);
  const expectedDest = path.join(EVAL_DIR, "expected", `${slug}.json`);
  const rel = (p: string) => path.relative(SCRAPER_DIR, p);

  if (!(await exists(source))) {
    console.error(`no fixture at ${rel(source)}; run pnpm extract ${slug} --fetch-only first`);
    process.exit(1);
  }
  for (const dest of [fixtureDest, expectedDest]) {
    if (await exists(dest)) {
      console.error(`refusing: ${rel(dest)} already exists`);
      process.exit(1);
    }
  }

  const template = {
    slug,
    _help: HELP,
    jobs: [
      {
        title: TODO,
        url: TODO,
        category: TODO,
        seniority: TODO,
        workMode: TODO,
        city: TODO,
        countries: TODO,
        locationInferred: TODO,
      },
    ],
  };

  await mkdir(path.dirname(fixtureDest), { recursive: true });
  await mkdir(path.dirname(expectedDest), { recursive: true });
  await copyFile(source, fixtureDest, constants.COPYFILE_EXCL);
  await writeFile(expectedDest, JSON.stringify(template, null, 2) + "\n", { flag: "wx" });
  console.log(`copied ${rel(source)} -> ${rel(fixtureDest)}`);
  console.log(`created ${rel(expectedDest)}; fill in the jobs, then run pnpm eval ${slug}`);
}

await main();
