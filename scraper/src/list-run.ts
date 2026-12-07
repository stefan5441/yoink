// List stage with the database (design.md steps 1-7): sync companies.yaml,
// render the careers page, check the page hash, find jobs, apply the
// lifecycle and record a ScrapeRun. Jobs without their own link get their URL
// by clicking their card (click-urls.ts).

import type { Browser } from "playwright";
import { log, type Company } from "./config.js";
import type { PrismaClient } from "./db.js";
import { findClickUrls } from "./click-urls.js";
import { runIsolated, withRetry } from "./db-retry.js";
import { adSource } from "./detail-resolve.js";
import { fingerprintJobs } from "./fingerprint.js";
import { isFailedRun, planListRun, planUnchangedRun, type ExistingJob, type JobUpdateData, type ListRunPlan, type RunStats } from "./lifecycle.js";
import { findJobs } from "./list-extract.js";
import { pageHash } from "./page-hash.js";
import { renderListPage, type OpenListPage } from "./render.js";

export type RunStatus = "unchanged" | "updated" | "failed" | "empty";

export type ListRunResult = {
  /** null if the ScrapeRun couldn't be recorded (database unreachable). */
  runId: number | null;
  status: RunStatus;
  found: number;
  stats: RunStats;
  error?: string;
  /** The rendered list page, kept open only while the company has pending same-page (anchor) jobs. */
  listPage: OpenListPage | null;
};

const EMPTY_STATS: RunStats = { seen: 0, new: 0, reopened: 0, urlChanged: 0, closed: 0 };

/**
 * Syncs companies.yaml into Company (upsert by slug). Companies no longer in
 * the yaml are disabled, never deleted. Returns slug → id.
 */
export async function syncCompanies(db: PrismaClient, companies: readonly Company[]): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const c of companies) {
    const data = { name: c.name, careersUrl: c.careersUrl, enabled: c.enabled };
    const row = await withRetry(() => db.company.upsert({ where: { slug: c.slug }, create: { slug: c.slug, ...data }, update: data }));
    ids.set(c.slug, row.id);
  }
  await withRetry(() => db.company.updateMany({ where: { slug: { notIn: companies.map((c) => c.slug) } }, data: { enabled: false } }));
  return ids;
}

/**
 * Applies a lifecycle plan (and the new page hash, if any) in one transaction,
 * retried as a whole on transient errors. Before a retry, a PageSnapshot with
 * the new hash saved since startedAt means the failed attempt did commit, so
 * jobs aren't created twice.
 */
async function applyPlan(db: PrismaClient, companyId: number, plan: ListRunPlan, newHash: string | null, startedAt: Date) {
  // Many rows get the same update (e.g. "seen now"): one updateMany per distinct change.
  const groups = new Map<string, { data: JobUpdateData; ids: number[] }>();
  for (const u of plan.updates) {
    const key = JSON.stringify(u.data);
    const group = groups.get(key) ?? { data: u.data, ids: [] };
    group.ids.push(u.id);
    groups.set(key, group);
  }
  const committed = async () =>
    newHash !== null &&
    (await db.pageSnapshot.count({ where: { companyId, contentHash: newHash, fetchedAt: { gte: startedAt } } })) > 0;
  await withRetry(
    () =>
      db.$transaction(
        async (tx) => {
          if (plan.creates.length) await tx.job.createMany({ data: plan.creates.map((c) => ({ ...c, companyId })) });
          for (const { data, ids } of groups.values()) await tx.job.updateMany({ where: { id: { in: ids } }, data });
          if (newHash) await tx.pageSnapshot.create({ data: { companyId, contentHash: newHash } });
        },
        { maxWait: 10_000, timeout: 60_000 },
      ),
    { beforeRetry: () => withRetry(committed) },
  );
}

async function loadJobs(db: PrismaClient, companyId: number): Promise<ExistingJob[]> {
  return withRetry(() => db.job.findMany({
    where: { companyId },
    select: {
      id: true,
      fingerprint: true,
      title: true,
      url: true,
      listedLocation: true,
      status: true,
      missedRuns: true,
      firstSeenAt: true,
      closedAt: true,
    },
  }));
}

/** Whether the company has pending jobs whose ad is a section of the list page. */
async function hasPendingAnchorJobs(db: PrismaClient, companyId: number, careersUrl: string): Promise<boolean> {
  const pending = await withRetry(() =>
    db.job.findMany({
      where: { companyId, detailStatus: "PENDING", detailAttempts: { lt: 3 } },
      select: { url: true },
    }),
  );
  return pending.some((j) => adSource(j.url, careersUrl) === "anchor");
}

type RunRecord = { status: RunStatus; found: number; stats: RunStats; error?: string };

/** Records a company's ScrapeRun; returns its id, or null (logged) if the database can't be reached. */
async function recordRun(db: PrismaClient, companyId: number, startedAt: Date, r: RunRecord): Promise<number | null> {
  const saved = await runIsolated("recording the ScrapeRun", () =>
    withRetry(() =>
      db.scrapeRun.create({
        data: {
          companyId,
          startedAt,
          status: r.status,
          jobsFound: r.found,
          jobsNew: r.stats.new,
          jobsClosed: r.stats.closed,
          detailsDone: 0,
          detailsFailed: 0,
          error: r.error ?? null,
        },
      }),
    ),
  );
  return saved.ok ? saved.value.id : null;
}

/** The result of a list run that threw unexpectedly, recorded as failed if the database is reachable. */
export async function recordFailedRun(db: PrismaClient, companyId: number, startedAt: Date, error: string): Promise<ListRunResult> {
  const result = { status: "failed" as const, found: 0, stats: EMPTY_STATS, error };
  return { ...result, runId: await recordRun(db, companyId, startedAt, result), listPage: null };
}

/** Runs the list stage for one company and records its ScrapeRun. Never throws for page, LLM or database errors. */
export async function runListStage(
  db: PrismaClient,
  browser: Browser,
  company: Company,
  companyId: number,
): Promise<ListRunResult> {
  const startedAt = new Date();
  let listPage: OpenListPage | null = null;
  let result: Omit<ListRunResult, "runId" | "listPage">;
  try {
    listPage = await renderListPage(browser, company.careersUrl, { ...company, keepOpen: true });
    const hash = pageHash(listPage.text, listPage.links);
    log(`  rendered ${listPage.text.length} chars, ${listPage.links.length} links`);
    const last = await withRetry(() => db.pageSnapshot.findFirst({ where: { companyId }, orderBy: { id: "desc" } }));
    const existing = await loadJobs(db, companyId);
    const now = new Date();

    if (last?.contentHash === hash) {
      log("  page unchanged since the last run");
      const plan = planUnchangedRun({ existing, now });
      await applyPlan(db, companyId, plan, null, startedAt);
      result = { status: "unchanged", found: plan.stats.seen, stats: plan.stats };
    } else {
      const fixture = { slug: company.slug, url: company.careersUrl, fetchedAt: now.toISOString(), text: listPage.text, links: listPage.links };
      const found = await findJobs(company, fixture);
      const { jobs, warnings: clickWarnings } = await findClickUrls(listPage.page, company.careersUrl, found.jobs, listPage.links.map((l) => l.url));
      for (const w of [...found.warnings, ...clickWarnings]) log(`  warn: ${w}`);
      log(`  found ${jobs.length} job(s)`);
      const openCount = existing.filter((j) => j.status !== "CLOSED").length;
      if (isFailedRun(openCount, jobs.length)) {
        throw new Error(`job count fell from ${openCount} to 0; keeping the old jobs open`);
      }
      const fps = fingerprintJobs(company.slug, company.careersUrl, jobs);
      const plan = planListRun({ existing, listed: jobs.map((j, i) => ({ ...j, fingerprint: fps[i] })), now });
      await applyPlan(db, companyId, plan, hash, startedAt);
      result = { status: jobs.length === 0 ? "empty" : "updated", found: jobs.length, stats: plan.stats };
    }
  } catch (err) {
    const error = (err as Error).message;
    log(`  FAILED: ${error}`);
    result = { status: "failed", found: 0, stats: EMPTY_STATS, error };
  }

  if (listPage) {
    const page = listPage;
    // Keep the page open only for pending anchor jobs; if that can't be checked, close it.
    const keep = await runIsolated("checking for pending anchor jobs", async () =>
      result.status !== "failed" && (await hasPendingAnchorJobs(db, companyId, company.careersUrl)),
    );
    if (!keep.ok || !keep.value) {
      await page.close().catch((err: Error) => log(`  couldn't close the list page: ${err.message}`));
      listPage = null;
    }
  }
  return { ...result, runId: await recordRun(db, companyId, startedAt, result), listPage };
}
