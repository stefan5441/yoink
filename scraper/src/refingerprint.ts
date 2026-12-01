// One-off after the fingerprint change (a job-specific URL no longer includes
// the listed location): re-computes stored fingerprints so no job closes or
// reopens because of the change. Dry run unless --apply.
//
//   pnpm --filter @yoink/scraper exec tsx src/refingerprint.ts [--apply]

import { parseArgs } from "node:util";
import { loadEnv, log } from "./config.js";
import { createDb } from "./db.js";
import { planRefingerprint } from "./refingerprint-plan.js";

async function main() {
  const { values } = parseArgs({ options: { apply: { type: "boolean", default: false } } });
  loadEnv();
  const db = createDb();
  try {
    const companies = await db.company.findMany({ select: { id: true, slug: true }, orderBy: { slug: "asc" } });
    const width = Math.max(...companies.map((c) => c.slug.length), 4);
    for (const company of companies) {
      const rows = await db.job.findMany({
        where: { companyId: company.id },
        select: { id: true, fingerprint: true, title: true, url: true, listedLocation: true, status: true, lastSeenAt: true },
      });
      const plan = planRefingerprint(company.slug, rows);
      console.log(
        `${company.slug.padEnd(width)}  rows ${String(rows.length).padStart(3)}  unchanged ${String(plan.unchanged).padStart(3)}` +
          `  updated ${String(plan.updates.length).padStart(3)}  unmatched ${plan.unmatched.length}  collisions ${plan.collisions.length}`,
      );
      if (plan.unmatched.length) log(`  unmatched job ids: ${plan.unmatched.join(", ")}`);
      if (plan.collisions.length) log(`  left on the old fingerprint (collision) job ids: ${plan.collisions.join(", ")}`);
      if (values.apply && plan.updates.length) {
        await db.$transaction(plan.updates.map((u) => db.job.update({ where: { id: u.id }, data: { fingerprint: u.fingerprint } })));
      }
    }
    log(values.apply ? "applied" : "dry run; pass --apply to write");
  } finally {
    await db.$disconnect();
  }
}

await main();
