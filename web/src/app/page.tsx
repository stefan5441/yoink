import { io } from "next/cache";
import { Suspense } from "react";
import { ActiveFilters, NoMatches } from "@/components/active-filters";
import { FilterPanel, type FacetCounts } from "@/components/filter-panel";
import { FilterSheet } from "@/components/filter-sheet";
import { LastRun } from "@/components/last-run";
import { JobList, JobListSkeleton } from "@/components/job-list";
import { RESULTS_ID } from "@/components/use-filter-navigation";
import { activeFilterChips, applyFilters, facetCounts, parseFilters } from "@/lib/filters";
import { getVisibleJobs } from "@/lib/jobs";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<JobsSkeleton />}>
      <Jobs searchParams={searchParams} />
    </Suspense>
  );
}

const jobsLabel = (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`;

/**
 * Sidebar + list on desktop; on mobile a sticky bar (Filters button, count) under the header instead of the
 * sidebar. Date headers stick below whichever bar is on top (`--list-sticky-top`).
 */
function Layout({ sidebar, bar, children }: { sidebar: React.ReactNode; bar: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-8 md:grid-cols-[232px_minmax(0,1fr)]">
      <aside aria-label="Filters" className="hidden md:block">
        <div className="sticky top-20 -mx-1 max-h-[calc(100dvh-5rem)] overflow-y-auto px-1 pb-6">{sidebar}</div>
      </aside>
      <div
        id={RESULTS_ID}
        className="min-w-0 scroll-mt-14 [--list-sticky-top:7rem] md:[--list-sticky-top:3.5rem]"
      >
        <div className="sticky top-14 z-20 -mx-4 -mt-6 mb-4 flex h-14 items-center justify-between gap-4 border-b bg-background px-4 md:hidden">
          {bar}
        </div>
        {children}
      </div>
    </div>
  );
}

async function Jobs({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const filters = parseFilters(await searchParams);
  const all = await getVisibleJobs();
  await io(); // "now" is per request, never part of the prerendered shell
  const now = new Date();

  const jobs = applyFilters(all, filters);
  const facets = facetCounts(all, filters);
  const counts: FacetCounts = {
    groups: Object.fromEntries(facets.groups),
    categories: Object.fromEntries(facets.categories),
    seniorities: Object.fromEntries(facets.seniorities),
    workModes: Object.fromEntries(facets.workModes),
    cities: facets.cities,
  };
  const panel = <FilterPanel filters={filters} counts={counts} />;

  return (
    <Layout
      sidebar={panel}
      bar={
        <>
          <FilterSheet activeCount={activeFilterChips(filters).length} resultCount={jobs.length}>
            {panel}
          </FilterSheet>
          <span aria-hidden className="text-sm text-subtle-foreground tabular-nums">
            {jobsLabel(jobs.length)}
          </span>
        </>
      }
    >
      {/* The header has no room for the freshness line on phones, so it sits here. */}
      <p className="mb-4 text-xs text-muted-foreground sm:hidden">
        <Suspense fallback="Updated daily">
          <LastRun />
        </Suspense>
      </p>
      {/* The one live region for the count; on mobile the bar shows it, so this is for screen readers only. */}
      <h1 aria-live="polite" className="sr-only text-xl font-semibold tabular-nums md:not-sr-only md:mb-4">
        {jobsLabel(jobs.length)} in Slovenia
      </h1>

      {jobs.length > 0 ? (
        <>
          <ActiveFilters filters={filters} className="mb-4" />
          <JobList jobs={jobs} now={now} />
        </>
      ) : all.length === 0 ? (
        <p className="border-y px-3 py-12 text-center text-sm text-subtle-foreground">No jobs yet.</p>
      ) : (
        <NoMatches filters={filters} />
      )}
    </Layout>
  );
}

function JobsSkeleton() {
  const bar = (w: string) => <span className={`block h-3 rounded-sm bg-muted ${w}`} />;
  return (
    <Layout
      sidebar={
        <div aria-hidden className="flex flex-col gap-3">
          {bar("w-12")}
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i}>{bar("w-full")}</span>
          ))}
        </div>
      }
      bar={<span className="block h-11 w-24 rounded-md border" />}
    >
      <p className="mb-4 text-xs text-muted-foreground sm:hidden">Updated daily</p>
      <div className="mb-4 hidden h-[25px] items-center md:flex">{bar("w-48")}</div>
      <JobListSkeleton />
    </Layout>
  );
}
