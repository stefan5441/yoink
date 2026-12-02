import { Badge } from "@/components/ui/badge";
import { firstSeenLabel } from "@/lib/dates";
import type { ListedJob } from "@/lib/job";
import { categoryLabel, WORK_MODE_LABELS } from "@/lib/labels";

export function JobRow({ job, now, showCompany = true }: { job: ListedJob; now: Date; showCompany?: boolean }) {
  const category = categoryLabel(job.category);
  const workMode =
    job.workMode && job.workMode !== "unspecified"
      ? WORK_MODE_LABELS[job.workMode as keyof typeof WORK_MODE_LABELS]
      : null;
  const place = job.cities.length ? job.cities.join(", ") : "Slovenia";

  return (
    <li>
      <a
        href={job.url}
        target="_blank"
        rel="noopener noreferrer"
        className="block rounded-lg border bg-card px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
          <h3 className="font-medium leading-snug">{job.title}</h3>
          <span className="text-xs whitespace-nowrap text-muted-foreground">{firstSeenLabel(job.firstSeenAt, now)}</span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {showCompany && (
            <>
              <span className="font-medium text-foreground/80">{job.companyName}</span>
              <span aria-hidden>·</span>
            </>
          )}
          <span>{place}</span>
          {workMode && (
            <>
              <span aria-hidden>·</span>
              <span>{workMode}</span>
            </>
          )}
          {category && <Badge variant="secondary">{category}</Badge>}
          {job.stale && <Badge variant="outline">old posting</Badge>}
        </div>
        {job.summary && <p className="mt-2 text-sm text-foreground/90">{job.summary}</p>}
      </a>
    </li>
  );
}
