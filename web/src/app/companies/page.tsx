import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRightIcon } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import { checkedLabel, daysAgo } from "@/lib/dates";
import { getCompanies, type CompanyListing } from "@/lib/jobs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Companies" };

/** A company whose page hasn't been read successfully for this long is muted. */
const HEALTHY_DAYS = 3;

export default function CompaniesPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-xl font-semibold">Companies</h1>
      <p className="mt-1 mb-6 text-sm text-subtle-foreground">Every company whose careers page yoink reads each day.</p>
      <Suspense fallback={<CompanyListSkeleton />}>
        <CompanyList />
      </Suspense>
    </div>
  );
}

const jobsLabel = (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`;

async function CompanyList() {
  const companies = await getCompanies();
  await io(); // health depends on today's date
  const now = new Date();

  if (companies.length === 0)
    return <p className="border-y px-3 py-12 text-center text-sm text-subtle-foreground">No companies yet.</p>;

  // Most open jobs first; the query already orders by name, and the sort is stable.
  const sorted = companies.toSorted((a, b) => b.openJobs - a.openJobs);

  return (
    <ul className="divide-y border-y">
      {sorted.map((c) => (
        <CompanyRow key={c.slug} company={c} now={now} />
      ))}
    </ul>
  );
}

function CompanyRow({ company: c, now }: { company: CompanyListing; now: Date }) {
  const healthy = c.lastOkAt !== null && daysAgo(c.lastOkAt, now) <= HEALTHY_DAYS;
  const checked = checkedLabel(c.lastOkAt, now);
  const lastChecked = healthy ? (
    checked
  ) : (
    <Tooltip
      content={
        c.lastOkAt
          ? `yoink hasn't read this careers page successfully for over ${HEALTHY_DAYS} days, so its jobs may be out of date.`
          : "yoink hasn't read this careers page successfully yet."
      }
    >
      {checked}
    </Tooltip>
  );

  return (
    <li
      className={cn(
        "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-3 py-2 md:grid-cols-[minmax(0,1fr)_5rem_9rem_auto]",
        healthy ? "text-subtle-foreground" : "text-muted-foreground",
      )}
    >
      <div className="min-w-0">
        <Link
          href={`/companies/${c.slug}`}
          className={cn(
            "relative block truncate rounded-sm font-medium underline-offset-4 after:absolute after:inset-x-0 after:-inset-y-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 md:after:hidden",
            healthy && "text-foreground",
          )}
        >
          {c.name}
        </Link>
        <p className="text-meta tabular-nums md:hidden">
          {jobsLabel(c.openJobs)} · {lastChecked}
        </p>
      </div>
      <span className="hidden text-sm tabular-nums md:block">{jobsLabel(c.openJobs)}</span>
      <span className="hidden text-meta md:block">{lastChecked}</span>
      <a
        href={c.careersUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1 rounded-sm text-meta hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 md:min-h-8"
      >
        Careers page
        <ArrowUpRightIcon aria-hidden className="size-3.5" />
      </a>
    </li>
  );
}

function CompanyListSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Loading companies" className="divide-y border-y">
      {Array.from({ length: 10 }, (_, i) => (
        <li key={i} aria-hidden className="flex h-[61px] items-center px-3 md:h-12">
          <span className="h-3.5 w-40 rounded-sm bg-muted" />
        </li>
      ))}
    </ul>
  );
}
