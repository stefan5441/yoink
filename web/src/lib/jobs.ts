// Cached reads for the site. Everything is tagged "jobs": the scraper's revalidate webhook
// invalidates it after each run, and the daily cache life is only a fallback.
import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "./db";
import type { ListedJob } from "./job";

export const JOBS_TAG = "jobs";

/** The jobs the site shows (design.md, Data model). Disabled companies (opt-outs) are hidden too. */
const visibleJob = {
  status: { in: ["OPEN", "STALE"] },
  inSlovenia: true,
  detailStatus: { in: ["DONE", "FAILED"] },
  company: { enabled: true },
} satisfies Prisma.JobWhereInput;

/** Every visible job, newest first. ~1–2k rows, so filtering happens in memory per request. */
export async function getVisibleJobs(): Promise<ListedJob[]> {
  "use cache";
  cacheTag(JOBS_TAG);
  cacheLife("days");

  const rows = await db.job.findMany({
    where: visibleJob,
    orderBy: [{ firstSeenAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      title: true,
      url: true,
      group: true,
      category: true,
      seniority: true,
      workMode: true,
      cities: true,
      summary: true,
      status: true,
      firstSeenAt: true,
      company: { select: { name: true, slug: true } },
    },
  });

  return rows.map(({ company, status, ...job }) => ({
    ...job,
    companyName: company.name,
    companySlug: company.slug,
    stale: status === "STALE",
  }));
}

export type CompanyListing = {
  slug: string;
  name: string;
  careersUrl: string;
  openJobs: number;
  /** Start of the last list run that didn't fail; null if there never was one. */
  lastOkAt: Date | null;
};

/** Every enabled company, by name. */
export async function getCompanies(): Promise<CompanyListing[]> {
  "use cache";
  cacheTag(JOBS_TAG);
  cacheLife("days");

  const [companies, jobCounts, lastOk] = await Promise.all([
    db.company.findMany({
      where: { enabled: true },
      orderBy: { name: "asc" },
      select: { id: true, slug: true, name: true, careersUrl: true },
    }),
    db.job.groupBy({ by: ["companyId"], where: visibleJob, _count: { _all: true } }),
    db.scrapeRun.groupBy({ by: ["companyId"], where: { status: { not: "failed" } }, _max: { startedAt: true } }),
  ]);

  const countBy = new Map(jobCounts.map((c) => [c.companyId, c._count._all]));
  const lastOkBy = new Map(lastOk.map((r) => [r.companyId, r._max.startedAt]));
  return companies
    .map(({ id, ...c }) => ({ ...c, openJobs: countBy.get(id) ?? 0, lastOkAt: lastOkBy.get(id) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, "sl"));
}

/** Start of the newest list run that didn't fail, across all companies; null if none yet. */
export async function getLastRun(): Promise<Date | null> {
  "use cache";
  cacheTag(JOBS_TAG);
  cacheLife("days");

  const run = await db.scrapeRun.findFirst({
    where: { status: { not: "failed" } },
    orderBy: { startedAt: "desc" },
    select: { startedAt: true },
  });
  return run?.startedAt ?? null;
}
