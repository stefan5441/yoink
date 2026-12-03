import { JobRow } from "@/components/job-row";
import { groupByDate } from "@/lib/dates";
import type { ListedJob } from "@/lib/job";

/**
 * Jobs split into Today / This week / Older by when they were first seen. The section headers stick under
 * the site header; pages with another sticky bar set `--list-sticky-top` to its bottom edge.
 */
export function JobList({ jobs, now, showCompany = true }: { jobs: ListedJob[]; now: Date; showCompany?: boolean }) {
  return (
    <div className="-mx-4 flex flex-col gap-6 md:mx-0">
      {groupByDate(jobs, now).map((section) => (
        <section key={section.bucket} aria-labelledby={`jobs-${section.bucket}`}>
          <SectionHeader id={`jobs-${section.bucket}`}>
            {section.label} <span className="tabular-nums">({section.jobs.length})</span>
          </SectionHeader>
          <ul className="divide-y border-b">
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
      className="sticky top-[var(--list-sticky-top,3.5rem)] z-10 border-b bg-background px-4 py-2 text-xs md:px-3 font-medium text-muted-foreground"
    >
      {children}
    </h2>
  );
}

/** Placeholder rows the same height as real ones, so nothing shifts when the list arrives. */
export function JobListSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading jobs" className="-mx-4 md:mx-0">
      <SectionHeader>
        <span className="inline-block h-3 w-16 rounded-sm bg-muted align-middle" />
      </SectionHeader>
      <ul className="divide-y border-b">
        {Array.from({ length: rows }, (_, i) => (
          <li key={i} aria-hidden className="grid grid-cols-[minmax(0,1fr)_auto] px-4 py-2 md:gap-x-4 md:px-3">
            <div className="flex flex-col">
              <span className="flex h-5 items-center">
                <span className="h-3.5 w-2/3 rounded-sm bg-muted" />
              </span>
              <span className="flex h-[18px] items-center">
                <span className="h-3 w-1/3 rounded-sm bg-muted" />
              </span>
              <span className="flex h-[18px] items-center">
                <span className="h-3 w-1/2 rounded-sm bg-muted" />
              </span>
            </div>
            <span className="hidden h-[18px] w-24 items-center md:flex">
              <span className="h-3 w-full rounded-sm bg-muted" />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
