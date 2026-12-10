import { cn } from "@/lib/utils";
import { JobRow } from "@/components/job-row";
import { groupByDate, type DateBucket } from "@/lib/dates";
import type { ListedJob } from "@/lib/job";

/**
 * Jobs split into Today / This week / Older by when they were first seen. The section headers stick under
 * the site header; pages with another sticky bar set `--list-sticky-top` to its bottom edge.
 */
const GRID = "grid gap-6 pt-4 md:grid-cols-2 lg:grid-cols-3";

export function JobList({
  jobs,
  now,
  showCompany = true,
  totals,
}: {
  jobs: ListedJob[];
  now: Date;
  showCompany?: boolean;
  /** Section sizes of the whole list when only part of it is shown (infinite scroll). */
  totals?: Record<DateBucket, number>;
}) {
  return (
    <div className="flex flex-col gap-8">
      {groupByDate(jobs, now).map((section) => (
        <section key={section.bucket} aria-labelledby={`jobs-${section.bucket}`}>
          <SectionHeader id={`jobs-${section.bucket}`}>
            {section.label} <span className="tabular-nums">({totals?.[section.bucket] ?? section.jobs.length})</span>
          </SectionHeader>
          <ul className={GRID}>
            {section.jobs.map((job) => (
              <JobRow key={job.id} job={job} now={now} showCompany={showCompany} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function SectionHeader({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <h2
      id={id}
      className="sticky top-[var(--list-sticky-top,0rem)] z-10 border-b bg-background py-2 text-xs font-medium text-muted-foreground"
    >
      {children}
    </h2>
  );
}

/** Placeholder cards the same height as real ones, so nothing shifts when the list arrives. */
export function JobListSkeleton({ rows = 9 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading jobs">
      <SectionHeader>
        <span className="inline-block h-3 w-16 rounded-sm bg-muted align-middle" />
      </SectionHeader>
      <SkeletonCards rows={rows} />
    </div>
  );
}

/** Placeholder cards in the list grid, also shown below the list while the next page loads. */
export function SkeletonCards({ rows, className }: { rows: number; className?: string }) {
  return (
    <ul aria-hidden className={cn(GRID, className)}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex h-52 flex-col gap-4 rounded-lg border bg-card p-6 shadow-[var(--card-shadow,none)]">
          <span className="h-6 w-24 rounded-md bg-muted" />
          <span className="h-4 w-2/3 rounded-sm bg-muted" />
          <span className="h-3 w-1/2 rounded-sm bg-muted" />
          <span className="mt-auto h-3 w-full rounded-sm bg-muted" />
        </li>
      ))}
    </ul>
  );
}
