// One-off after checkSummary started stripping HTML: some stored summaries
// contain tags such as "</br>". Re-runs checkSummary on every stored summary
// and updates the rows it changes. Dry run unless --apply.
//
//   pnpm --filter @yoink/scraper exec tsx src/clean-summaries.ts [--apply]

import { parseArgs } from "node:util";
import { loadEnv, log } from "./config.js";
import { createDb } from "./db.js";
import { checkSummary } from "./detail-resolve.js";

async function main() {
  const { values } = parseArgs({ options: { apply: { type: "boolean", default: false } } });
  loadEnv();
  const db = createDb();
  try {
    const rows = await db.job.findMany({ where: { summary: { not: null } }, select: { id: true, summary: true }, orderBy: { id: "asc" } });
    const updates = rows.flatMap((r) => {
      const cleaned = checkSummary(r.summary!).summary;
      return cleaned === r.summary ? [] : [{ id: r.id, before: r.summary!, after: cleaned }];
    });
    for (const u of updates) console.log(`#${u.id}  ${JSON.stringify(u.before)}\n    → ${JSON.stringify(u.after)}`);
    console.log(`summaries ${rows.length}  changed ${updates.length}`);
    if (values.apply && updates.length) {
      await db.$transaction(updates.map((u) => db.job.update({ where: { id: u.id }, data: { summary: u.after } })));
    }
    log(values.apply ? "applied" : "dry run; pass --apply to write");
  } finally {
    await db.$disconnect();
  }
}

await main();
