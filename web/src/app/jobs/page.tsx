import type { Metadata } from "next";
import { io } from "next/cache";
import { Suspense } from "react";
import { ActiveFilters, NoMatches } from "@/components/active-filters";
import { FilterBar } from "@/components/filter-bar";
import { FilterPanel, type FacetCounts } from "@/components/filter-panel";
import { FilterSheet } from "@/components/filter-sheet";
import { PageHeader } from "@/components/page-header";
import { LastRun } from "@/components/last-run";
import { InfiniteJobList } from "@/components/infinite-job-list";
import { JobListSkeleton } from "@/components/job-list";
import { RESULTS_ID } from "@/components/use-filter-navigation";
import { activeFilterChips, applyFilters, facetCounts, parseFilters, serializeFilters } from "@/lib/filters";
import { getVisibleJobs } from "@/lib/jobs";
import { pageAfter, sectionTotals } from "@/lib/pagination";

export const metadata: Metadata = { title: "Jobs" };

export default function JobsPage({ searchParams }: PageProps<"/jobs">) {
  return (
    <>
      <PageHeader title="Jobs" description="Every open job from the careers pages yoink reads, newest first." />
      <Suspense fallback={<JobsSkeleton />}>
        <Jobs searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const jobsLabel = (n: number) => `${n} ${n === 1 ? "job" : "jobs"}`;

/**
 * Filter dropdowns above the list on desktop; on mobile a sticky bar (Filters button, count) under the header
 * that opens a sheet. Date headers stick below whichever bar is on top (`--list-sticky-top`).
 */
function Layout({ bar, children }: { bar: React.ReactNode; children: React.ReactNode }) {
  return (
    <div id={RESULTS_ID} className="min-w-0 [--list-sticky-top:3.5rem] md:[--list-sticky-top:0rem]">
      <div className="sticky top-0 z-20 -mx-4 mb-4 flex h-14 items-center justify-between gap-4 border-b bg-background px-4 md:hidden">
        {bar}
      </div>
      {children}
    </div>
  );
}

async function Jobs({ searchParams }: Pick<PageProps<"/jobs">, "searchParams">) {
  const filters = parseFilters(await searchParams);
  const all = await getVisibleJobs();
  await io(); // "now" is per request, never part of the prerendered shell
  const now = new Date();

  const jobs = applyFilters(all, filters);
  const query = serializeFilters(filters);
  const firstPage = pageAfter(jobs, null);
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
      <p aria-live="polite" className="sr-only">
        {jobsLabel(jobs.length)} in Slovenia
      </p>

      <FilterBar filters={filters} counts={counts} />

      {jobs.length > 0 ? (
        <>
          <ActiveFilters filters={filters} className="mt-4" />
          <div className="mt-4" />
          <InfiniteJobList
            key={query}
            initialJobs={firstPage.jobs}
            initialCursor={firstPage.nextCursor}
            query={query}
            total={jobs.length}
            totals={sectionTotals(jobs, now)}
            now={now}
          />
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
  return (
    <Layout bar={<span className="block h-11 w-24 rounded-md border" />}>
      <p className="mb-4 text-xs text-muted-foreground sm:hidden">Updated daily</p>
      <div aria-hidden className="mb-4 hidden gap-2 md:flex">
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} className="block h-8 w-24 rounded-md border" />
        ))}
      </div>
      <JobListSkeleton />
    </Layout>
  );
}
