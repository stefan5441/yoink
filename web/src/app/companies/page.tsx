import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRightIcon, MapPinIcon } from "lucide-react";
import { CategoryBadge } from "@/components/category-badge";
import { PageHeader } from "@/components/page-header";
import { Tooltip } from "@/components/ui/tooltip";
import { checkedLabel, daysAgo } from "@/lib/dates";
import { companyProfiles, type CompanyProfile } from "@/lib/companies";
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

/** Name · jobs · categories · place (from 1024px) · last checked · careers page. Phones stack them under the name. */
const ROW_GRID =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 md:grid-cols-[minmax(0,0.8fr)_4.5rem_minmax(0,1.6fr)_7.5rem_auto] md:gap-x-6 lg:grid-cols-[minmax(0,0.8fr)_4.5rem_minmax(0,1.6fr)_11rem_7.5rem_auto]";

async function CompanyList() {
  const [companies, jobs] = await Promise.all([getCompanies(), getVisibleJobs()]);
  await io(); // health and "new this week" depend on today's date
  const now = new Date();

  if (companies.length === 0)
    return <p className={cn(PANEL, "px-4 py-12 text-center text-sm text-subtle-foreground")}>No companies yet.</p>;

  const profiles = companyProfiles(jobs, now);
  // Most open jobs first; the query already orders by name, and the sort is stable.
  const sorted = companies.toSorted((a, b) => b.openJobs - a.openJobs);

  return (
    <ul className={cn(PANEL, "divide-y")}>
      {sorted.map((c) => (
        <CompanyRow key={c.slug} company={c} profile={profiles.get(c.slug)} now={now} />
      ))}
    </ul>
  );
}

function CompanyRow({
  company: c,
  profile: p,
  now,
}: {
  company: CompanyListing;
  profile: CompanyProfile | undefined;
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
  const hiring = c.openJobs > 0 && p !== undefined;
  const newThisWeek = p?.newThisWeek ?? 0;

  const categories = hiring ? (
    <div className="flex min-w-0 flex-wrap items-center gap-1">
      {p.topCategories.map((cat) => (
        <CategoryBadge key={cat} category={cat} size="sm" />
      ))}
      {p.moreCategories > 0 && (
        <span className="shrink-0 pl-1 text-meta text-muted-foreground tabular-nums">+{p.moreCategories}</span>
      )}
    </div>
  ) : (
    <span className="text-meta text-muted-foreground">Not hiring right now</span>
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
      <div className="hidden min-w-0 md:block">{categories}</div>
      <span className="hidden min-w-0 items-center gap-2 text-meta lg:flex">
        {hiring && <Place profile={p} />}
      </span>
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
      {/* Phones: the badges get their own full-width line under the name and the careers link. */}
      <div className="order-last col-span-2 mt-2 md:hidden">{categories}</div>
    </li>
  );
}

/** "Ljubljana, Maribor +1 · remote"; "Slovenia" when no job names a city. */
function Place({ profile: p }: { profile: CompanyProfile }) {
  const cities = p.cities.length ? p.cities.join(", ") : "Slovenia";
  return (
    <>
      <MapPinIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate">
        {cities}
        {p.moreCities > 0 && <span className="text-muted-foreground tabular-nums"> +{p.moreCities}</span>}
        {p.remote && " · remote"}
      </span>
    </>
  );
}

function CompanyListSkeleton() {
  return (
    <ul aria-busy="true" aria-label="Loading companies" className={cn(PANEL, "divide-y")}>
      {Array.from({ length: 10 }, (_, i) => (
        <li key={i} aria-hidden className={cn(ROW_GRID, "h-[97px] md:h-[63px]")}>
          <span className="h-3.5 w-40 rounded-sm bg-muted" />
        </li>
      ))}
    </ul>
  );
}
