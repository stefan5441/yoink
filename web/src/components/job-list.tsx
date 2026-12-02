import { JobRow } from "@/components/job-row";
import { groupByDate } from "@/lib/dates";
import type { ListedJob } from "@/lib/job";

/** Jobs split into Today / This week / Older by when they were first seen. */
export function JobList({ jobs, now, showCompany = true }: { jobs: ListedJob[]; now: Date; showCompany?: boolean }) {
  return (
    <div className="flex flex-col gap-8">
      {groupByDate(jobs, now).map((section) => (
        <section key={section.bucket} aria-labelledby={`jobs-${section.bucket}`}>
          <h2 id={`jobs-${section.bucket}`} className="mb-3 text-sm font-medium text-muted-foreground">
            {section.label} <span className="tabular-nums">({section.jobs.length})</span>
          </h2>
          <ul className="flex flex-col gap-2">
            {section.jobs.map((job) => (
              <JobRow key={job.id} job={job} now={now} showCompany={showCompany} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
