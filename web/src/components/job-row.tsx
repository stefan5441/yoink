import { ArrowUpRightIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { firstSeenLabel } from "@/lib/dates";
import type { ListedJob } from "@/lib/job";
import { categoryLabel, WORK_MODE_LABELS } from "@/lib/labels";

const metaBadge = "h-auto py-0 leading-4";

/**
 * One job: a full-width row that links to the company's own ad (docs/ui-guidelines.md, "Job row").
 * Line 1 title, line 2 company · location · work mode · category, line 3 our summary; "first seen" on the right
 * (on mobile, at the end of line 2).
 */
export function JobRow({ job, now, showCompany = true }: { job: ListedJob; now: Date; showCompany?: boolean }) {
  const category = categoryLabel(job.category);
  const workMode =
    job.workMode && job.workMode !== "unspecified"
      ? WORK_MODE_LABELS[job.workMode as keyof typeof WORK_MODE_LABELS]
      : null;
  const place = job.cities.length ? job.cities.join(", ") : "Slovenia";
  const firstSeen = firstSeenLabel(job.firstSeenAt, now);

  const meta: React.ReactNode[] = [
    showCompany && (
      <span key="company" className="min-w-0 truncate">
        {job.companyName}
      </span>
    ),
    <span key="place" className="min-w-0 truncate">
      {place}
    </span>,
    workMode && (
      <span key="mode" className="shrink-0">
        {workMode}
      </span>
    ),
  ].filter(Boolean);

  return (
    <li>
      <a
        href={job.url}
        target="_blank"
        rel="noopener noreferrer"
        className="grid grid-cols-[minmax(0,1fr)_auto] px-4 py-2 text-foreground md:gap-x-4 md:px-3 transition-colors duration-100 visited:text-subtle-foreground hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2"
      >
        <div className="min-w-0">
          <h3 className="line-clamp-2 text-title leading-tight font-medium md:text-base md:leading-tight">
            {job.title}
            <ArrowUpRightIcon aria-hidden className="ml-1 inline size-3.5 align-[-1px] text-muted-foreground" />
          </h3>
          <p className="flex min-w-0 items-center gap-x-1 text-meta md:gap-x-2 whitespace-nowrap text-subtle-foreground">
            {meta.map((item, i) => (
              <Sep key={i} first={i === 0}>
                {item}
              </Sep>
            ))}
            {category && (
              <Badge variant="outline" className={`${metaBadge} min-w-8 shrink`}>
                <span className="truncate">{category}</span>
              </Badge>
            )}
            {job.stale && (
              <Badge variant="stale" className={`${metaBadge} md:hidden`}>
                old posting
              </Badge>
            )}
            {/* On phones the date ends line 2, short: the "first seen" prefix is for screen readers only. */}
            <span className="ml-auto shrink-0 pl-2 text-muted-foreground tabular-nums md:hidden">
              <span className="sr-only">first seen </span>
              {firstSeen.replace(/^first seen /, "")}
            </span>
          </p>
          {job.summary && <p className="truncate text-meta text-muted-foreground">{job.summary}</p>}
        </div>
        <div className="hidden flex-col items-end gap-1 md:flex">
          <span className="text-meta whitespace-nowrap text-muted-foreground tabular-nums">{firstSeen}</span>
          {job.stale && (
            <Badge variant="stale" className={metaBadge}>
              old posting
            </Badge>
          )}
        </div>
      </a>
    </li>
  );
}

function Sep({ first, children }: { first: boolean; children: React.ReactNode }) {
  if (first) return children;
  return (
    <>
      <span aria-hidden className="shrink-0">
        ·
      </span>
      {children}
    </>
  );
}
