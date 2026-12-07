// Detail stage with the database (design.md steps 8-12): fetch and classify
// each pending job's ad once, write the result back, and after 3 failures
// classify the job from its title and listedLocation alone. Database writes
// are retried on transient errors; one job's failure never stops the stage.

import { log, type Company } from "./config.js";
import type { PrismaClient } from "./db.js";
import { runIsolated, withRetry } from "./db-retry.js";
import { CLASSIFIER_VERSION, classifyJob } from "./detail-classify.js";
import type { AdFetcher } from "./detail-fetch.js";
import { adSource, finalizeDetail, type DetailResult } from "./detail-resolve.js";
import { MAX_DETAIL_ATTEMPTS, detailFailure } from "./lifecycle.js";
import { LlmUnavailableError, isTransientLlmError } from "./llm-errors.js";
import type { OpenListPage } from "./render.js";

export type DetailJob = { id: number; companyId: number; title: string; url: string; listedLocation: string | null };

export type CompanyContext = {
  company: Company;
  /** The rendered list page, for same-page (anchor) jobs; null if it isn't open. */
  listPage: OpenListPage | null;
};

export type DetailCounts = { done: number; failed: number };

export const isAnchorJob = (job: DetailJob, company: Company) => adSource(job.url, company.careersUrl) === "anchor";

/** The company's other open job URLs, needed to find an anchor job's section. */
async function otherOpenUrls(db: PrismaClient, job: DetailJob): Promise<string[]> {
  const rows = await withRetry(() =>
    db.job.findMany({
      where: { companyId: job.companyId, status: { not: "CLOSED" }, id: { not: job.id } },
      select: { url: true },
    }),
  );
  return rows.map((r) => r.url);
}

function finalize(classification: Parameters<typeof finalizeDetail>[0]): DetailResult {
  const { result, warnings } = finalizeDetail(classification);
  for (const w of warnings) log(`    warn: ${w}`);
  return result;
}

/** Classifies a job; a transient LLM error (unreachable, timeout, 5xx) becomes an LlmUnavailableError. */
async function classify(input: Parameters<typeof classifyJob>[0]): Promise<DetailResult> {
  try {
    return finalize(await classifyJob(input));
  } catch (err) {
    throw isTransientLlmError(err) ? new LlmUnavailableError(err) : err;
  }
}

/** Fetches a job's ad (polite: robots.txt, per-host throttle) and classifies it. */
export async function classifyFromAd(db: PrismaClient, fetcher: AdFetcher, job: DetailJob, ctx: CompanyContext): Promise<DetailResult> {
  const { text, source } = await fetcher.fetch(job.url, job.title, adSource(job.url, ctx.company.careersUrl), {
    listPage: ctx.listPage?.page ?? null,
    otherUrls: isAnchorJob(job, ctx.company) ? await otherOpenUrls(db, job) : [],
  });
  log(`    ad text: ${source}, ${text.length} chars`);
  return classify({ title: job.title, listedLocation: job.listedLocation, adText: text });
}

/** Classifies a job from its title and listedLocation alone (no request to the site). */
export async function classifyFromTitle(job: DetailJob): Promise<DetailResult> {
  return classify({ title: job.title, listedLocation: job.listedLocation, adText: null });
}

/** Title-only classification of a FAILED job; on error it stays unclassified and is retried next run. */
async function classifyFailed(db: PrismaClient, job: DetailJob): Promise<boolean> {
  try {
    const result = await classifyFromTitle(job);
    await withRetry(() => db.job.update({ where: { id: job.id }, data: { ...result, classifierVersion: CLASSIFIER_VERSION } }));
    log(`    classified from the title: ${result.category}, ${result.seniority}`);
    return true;
  } catch (err) {
    log(`    title-only classification failed: ${(err as Error).message}`);
    return false;
  }
}

type PendingJob = DetailJob & { detailAttempts: number };

/**
 * Fetches and classifies one PENDING job and saves the result. A fetch error
 * or a non-transient LLM error counts as a detail attempt (design.md, step
 * 12). A transient LLM error (API unreachable, timeout, overloaded) or a
 * database error while saving doesn't: the job stays PENDING for the next run,
 * and this throws. Otherwise returns whether the ad was classified.
 */
async function processPending(db: PrismaClient, fetcher: AdFetcher, job: PendingJob, ctx: CompanyContext): Promise<boolean> {
  let result: DetailResult;
  try {
    result = await classifyFromAd(db, fetcher, job, ctx);
  } catch (err) {
    if (err instanceof LlmUnavailableError) throw new Error(`${err.message} (left pending, no attempt counted)`);
    const next = detailFailure(job.detailAttempts);
    log(`    FAILED (attempt ${next.detailAttempts}/${MAX_DETAIL_ATTEMPTS}): ${(err as Error).message}`);
    await withRetry(() => db.job.update({ where: { id: job.id }, data: next }));
    if (next.detailStatus === "FAILED") await classifyFailed(db, job);
    return false;
  }
  try {
    await withRetry(() =>
      db.job.update({
        where: { id: job.id },
        data: { ...result, detailStatus: "DONE", detailFetchedAt: new Date(), classifierVersion: CLASSIFIER_VERSION },
      }),
    );
  } catch (err) {
    throw new Error(`classified, but saving failed (left pending, no attempt counted): ${(err as Error).message}`);
  }
  log(`    ${result.category}, ${result.seniority}, ${result.workMode}, ${result.countries.join("/")}`);
  return true;
}

/**
 * Picks the run's companies' jobs with detailStatus PENDING and fewer than 3
 * attempts, plus FAILED jobs not yet classified from their title, and
 * processes them one at a time. Returns done / failed counts per company id.
 */
export async function runDetailStage(
  db: PrismaClient,
  fetcher: AdFetcher,
  contexts: ReadonlyMap<number, CompanyContext>,
): Promise<Map<number, DetailCounts>> {
  const counts = new Map<number, DetailCounts>();
  for (const id of contexts.keys()) counts.set(id, { done: 0, failed: 0 });
  const select = { id: true, companyId: true, title: true, url: true, listedLocation: true, detailAttempts: true, detailStatus: true } as const;
  const loaded = await runIsolated("loading the detail stage's jobs", () =>
    withRetry(() =>
      db.job.findMany({
        where: {
          companyId: { in: [...contexts.keys()] },
          OR: [
            { detailStatus: "PENDING", detailAttempts: { lt: MAX_DETAIL_ATTEMPTS } },
            { detailStatus: "FAILED", classifierVersion: 0 },
          ],
        },
        select,
        orderBy: { id: "asc" },
      }),
    ),
  );
  if (!loaded.ok) {
    log("detail stage skipped: pending jobs are left for the next run");
    return counts;
  }
  const jobs = loaded.value;
  if (jobs.length) log(`detail stage: ${jobs.length} job(s)`);

  for (const job of jobs) {
    const ctx = contexts.get(job.companyId)!;
    const c = counts.get(job.companyId)!;
    log(`[${ctx.company.slug}] ${job.title}  ${job.url}`);

    if (job.detailStatus === "FAILED") {
      await classifyFailed(db, job);
      continue;
    }
    if (isAnchorJob(job, ctx.company) && !ctx.listPage) {
      log("    list page isn't open (list run failed?); left for the next run");
      continue;
    }
    const outcome = await runIsolated(`job ${job.id}`, () => processPending(db, fetcher, job, ctx));
    if (outcome.ok && outcome.value) c.done++;
    else c.failed++;
  }
  return counts;
}
