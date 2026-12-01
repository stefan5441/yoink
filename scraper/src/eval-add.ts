// Adds a case to an eval:
//
//   pnpm eval:add list <slug>
//
// Copies the current fixtures/list/<slug>.txt to eval/list/<slug>.txt (frozen
// there; scrape runs never write to eval/) and creates
// eval/list/<slug>.expected.json with a TODO template to fill in by hand.
// Refuses to overwrite either file.
//
// (eval:add detail <slug> <jobUrl> comes with the detail stage, Phase 1b.)

import { constants } from "node:fs";
import { access, copyFile, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { EVAL_DIR, SCRAPER_DIR, listFixturePath, loadCompanies } from "./config.js";
import { TODO } from "./eval-list-match.js";

const LIST_HELP =
  "List every real job opening shown in the fixture (eval/list/<slug>.txt) and on the live page: no open applications, " +
  "blog posts or departments. title: exactly as published. url: the link that opens the job's ad, or null if the job " +
  "has no link of its own. listedLocation: the job's own location text from its card or row, without labels like " +
  "'Location:', or null if it shows none. Labels come only from what the fixture says. Jobs whose title is TODO are " +
  "ignored; fields left as TODO aren't scored. An empty jobs list means the page has no openings.";

const exists = (p: string) =>
  access(p).then(
    () => true,
    () => false,
  );

const usage = () => {
  console.error("usage: pnpm eval:add list <slug>");
  process.exit(2);
};

async function addList(slug: string) {
  if (!(await loadCompanies()).some((c) => c.slug === slug)) {
    console.error(`unknown slug: ${slug}`);
    process.exit(1);
  }
  const rel = (p: string) => path.relative(SCRAPER_DIR, p);
  const source = listFixturePath(slug);
  const fixtureDest = path.join(EVAL_DIR, "list", `${slug}.txt`);
  const expectedDest = path.join(EVAL_DIR, "list", `${slug}.expected.json`);

  if (!(await exists(source))) {
    console.error(`no fixture at ${rel(source)}; run pnpm scrape:list ${slug} --fetch-only first`);
    process.exit(1);
  }
  for (const dest of [fixtureDest, expectedDest]) {
    if (await exists(dest)) {
      console.error(`refusing: ${rel(dest)} already exists`);
      process.exit(1);
    }
  }

  const template = { slug, _help: LIST_HELP, jobs: [{ title: TODO, url: TODO, listedLocation: TODO }] };
  await mkdir(path.dirname(fixtureDest), { recursive: true });
  await copyFile(source, fixtureDest, constants.COPYFILE_EXCL);
  await writeFile(expectedDest, JSON.stringify(template, null, 2) + "\n", { flag: "wx" });
  console.log(`copied ${rel(source)} -> ${rel(fixtureDest)}`);
  console.log(`created ${rel(expectedDest)}; label the jobs, then run pnpm eval:list ${slug}`);
}

async function main() {
  const [kind, ...rest] = process.argv.slice(2);
  if (kind === "list" && rest.length === 1) return addList(rest[0]);
  if (kind === "detail") {
    console.error("eval:add detail comes with the detail stage (Phase 1b), not built yet");
    process.exit(1);
  }
  usage();
}

await main();
