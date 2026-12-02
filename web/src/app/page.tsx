import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { FilterPanel, type FacetCounts } from "@/components/filter-panel";
import { FilterSheet } from "@/components/filter-sheet";
import { JobList } from "@/components/job-list";
import { applyFilters, facetCounts, parseFilters, type Filters } from "@/lib/filters";
import { getVisibleJobs } from "@/lib/jobs";

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Loading jobs…</p>}>
      <Jobs searchParams={searchParams} />
    </Suspense>
  );
}

function activeCount(f: Filters): number {
  return f.categories.length + f.seniorities.length + f.workModes.length + f.cities.length;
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
    <div className="grid gap-8 md:grid-cols-[14rem_1fr]">
      <aside className="hidden md:block">
        <div className="sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto pr-2 pb-6">{panel}</div>
      </aside>

      <div className="min-w-0">
        <div className="mb-6 flex items-center justify-between gap-4">
          <h1 className="text-lg font-semibold tracking-tight">
            <span className="tabular-nums">{jobs.length}</span> {jobs.length === 1 ? "job" : "jobs"} in Slovenia
          </h1>
          <div className="md:hidden">
            <FilterSheet activeCount={activeCount(filters)}>{panel}</FilterSheet>
          </div>
        </div>

        {jobs.length > 0 ? (
          <JobList jobs={jobs} now={now} />
        ) : (
          <div className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
            {all.length === 0 ? (
              "No jobs yet."
            ) : (
              <>
                No jobs match these filters.{" "}
                <Link href="/" className="underline underline-offset-4 hover:text-foreground">
                  Clear filters
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
