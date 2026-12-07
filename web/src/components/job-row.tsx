import { ArrowUpRightIcon, Building2Icon, BriefcaseIcon, HouseIcon, LaptopIcon, MapPinIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { categoryHue } from "@/lib/category-style";
import { firstSeenLabel } from "@/lib/dates";
import type { ListedJob } from "@/lib/job";
import { categoryLabel, WORK_MODE_LABELS } from "@/lib/labels";

const WORK_MODE_ICONS = { onsite: BriefcaseIcon, hybrid: LaptopIcon, remote: HouseIcon } as const;

/**
 * One job as a card that links to the company's own ad. Top: category (colored badge) and "first seen";
 * then the title, company / place / work mode with icons, and our summary.
 */
export function JobRow({ job, now, showCompany = true }: { job: ListedJob; now: Date; showCompany?: boolean }) {
  const category = categoryLabel(job.category);
  const mode = job.workMode && job.workMode !== "unspecified" ? (job.workMode as keyof typeof WORK_MODE_ICONS) : null;
  const ModeIcon = mode ? WORK_MODE_ICONS[mode] : null;
  const place = job.cities.length ? job.cities.join(", ") : "Slovenia";
  const firstSeen = firstSeenLabel(job.firstSeenAt, now);

  return (
    <li className="flex">
      <a
        href={job.url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full min-w-0 flex-col gap-4 rounded-lg border bg-card p-6 text-foreground shadow-[var(--card-shadow,none)] transition-[color,background-color,border-color,box-shadow] duration-100 visited:text-subtle-foreground hover:border-input hover:bg-[var(--card-hover,var(--hover))] hover:shadow-[var(--card-shadow-hover,none)] focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        <div className="flex min-h-6 items-start justify-between gap-3">
          {category ? (
            <span
              style={{ "--category-hue": categoryHue(job.category) } as React.CSSProperties}
              className="category-badge inline-flex h-6 max-w-full min-w-0 items-center rounded-md px-2 text-xs font-medium"
            >
              <span className="truncate">{category}</span>
            </span>
          ) : (
            <span />
          )}
          <span className="flex shrink-0 flex-col items-end gap-1">
            <span className="text-meta whitespace-nowrap text-muted-foreground tabular-nums">{firstSeen}</span>
            {job.stale && <Badge variant="stale">old posting</Badge>}
          </span>
        </div>

        <h3 className="line-clamp-2 text-base leading-tight font-medium">
          {job.title}
          <ArrowUpRightIcon aria-hidden className="ml-1 inline size-3.5 align-[-1px] text-muted-foreground" />
        </h3>

        <ul className="flex flex-col gap-2 text-meta text-subtle-foreground">
          {showCompany && <Meta icon={Building2Icon}>{job.companyName}</Meta>}
          <Meta icon={MapPinIcon}>{place}</Meta>
          {mode && ModeIcon && <Meta icon={ModeIcon}>{WORK_MODE_LABELS[mode]}</Meta>}
        </ul>

        {job.summary && <p className="mt-auto line-clamp-2 text-meta text-muted-foreground">{job.summary}</p>}
      </a>
    </li>
  );
}

function Meta({ icon: Icon, children }: { icon: React.ComponentType<{ className?: string }>; children: React.ReactNode }) {
  return (
    <li className="flex min-w-0 items-center gap-2">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate">{children}</span>
    </li>
  );
}
