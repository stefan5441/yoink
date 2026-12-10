import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRightIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Tooltip } from "@/components/ui/tooltip";
import { checkedLabel, daysAgo } from "@/lib/dates";
import { newThisWeekByCompany } from "@/lib/companies";
import { getCompanies, getVisibleJobs, type CompanyListing } from "@/lib/jobs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Companies" };

/** A company whose page hasn't been read successfully for this long is muted. */
const HEALTHY_DAYS = 3;

export default function CompaniesPage() {
  return (
    <div>
      <PageHeader title="Companies" description="Every company whose careers page yoink reads each day." />
      <Suspense fallback={<CompanyListSkeleton />}>
        <CompanyList />
      </Suspense>
    </div>
  );
}

const jobsLabel = (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`;

const PANEL = "overflow-hidden rounded-lg border bg-card shadow-[var(--card-shadow,none)]";

/** Name · jobs · last checked · careers page. Phones put jobs and last checked under the name. */
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 md:min-h-[63px] md:grid-cols-[minmax(0,1fr)_6rem_10rem_auto] md:gap-x-6";

async function CompanyList() {
  const [companies, jobs] = await Promise.all([getCompanies(), getVisibleJobs()]);
  await io(); // health and "new this week" depend on today's date
  const now = new Date();

  if (companies.length === 0)
    return <p className={cn(PANEL, "px-4 py-12 text-center text-sm text-subtle-foreground")}>No companies yet.</p>;

  const newThisWeek = newThisWeekByCompany(jobs, now);
  // Most open jobs first; the query already orders by name, and the sort is stable.
  const sorted = companies.toSorted((a, b) => b.openJobs - a.openJobs);

  return (
    <ul className={cn(PANEL, "divide-y")}>
      {sorted.map((c) => (
        <CompanyRow key={c.slug} company={c} newThisWeek={newThisWeek.get(c.slug) ?? 0} now={now} />
      ))}
    </ul>
  );
}

function CompanyRow({
  company: c,
  newThisWeek,
  now,
}: {
  company: CompanyListing;
  newThisWeek: number;
  now: Date;
}) {
  const healthy = c.lastOkAt !== null && daysAgo(c.lastOkAt, now) <= HEALTHY_DAYS;
  const checked = checkedLabel(c.lastOkAt, now);
  const lastChecked = healthy ? (
    checked
  ) : (
    // Above the row's stretched link, so the tooltip can be hovered.
    <span className="relative z-10">
      <Tooltip
        content={
          c.lastOkAt
            ? `yoink hasn't read this careers page successfully for over ${HEALTHY_DAYS} days, so its jobs may be out of date.`
            : "yoink hasn't read this careers page successfully yet."
        }
      >
        {checked}
      </Tooltip>
    </span>
  );
  return (
    <li
      className={cn(
        ROW_GRID,
        "relative py-3 transition-colors duration-100 hover:bg-[var(--card-hover,var(--hover))]",
        healthy ? "text-subtle-foreground" : "text-muted-foreground",
      )}
    >
      <div className="min-w-0">
        <Link
          href={`/companies/${c.slug}`}
          className={cn(
            "block truncate rounded-sm font-medium after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2",
            healthy && "text-foreground",
          )}
        >
          {c.name}
        </Link>
        {newThisWeek > 0 && (
          <p className="hidden text-meta text-muted-foreground tabular-nums md:block">{newThisWeek} new this week</p>
        )}
        <p className="text-meta tabular-nums md:hidden">
          {jobsLabel(c.openJobs)}
          {newThisWeek > 0 && ` · ${newThisWeek} new`} · {lastChecked}
        </p>
      </div>
      <span className="hidden text-sm tabular-nums md:block">{jobsLabel(c.openJobs)}</span>
      <span className="hidden text-meta md:block">{lastChecked}</span>
      <a
        href={c.careersUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="relative z-10 inline-flex min-h-11 items-center gap-1 rounded-sm text-meta hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 md:min-h-8"
      >
        Careers page
        <ArrowUpRightIcon aria-hidden className="size-3.5" />
      </a>
    </li>
  );
}

function CompanyListSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Loading companies" className={cn(PANEL, "divide-y")}>
      {Array.from({ length: 10 }, (_, i) => (
        <li key={i} aria-hidden className={cn(ROW_GRID, "h-[69px] md:h-[63px]")}>
          <span className="h-3.5 w-40 rounded-sm bg-muted" />
        </li>
      ))}
    </ul>
  );
}
