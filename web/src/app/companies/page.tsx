import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLinkIcon } from "lucide-react";
import { daysAgo, formatDate } from "@/lib/dates";
import { getCompanies } from "@/lib/jobs";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Companies" };

/** A company whose page hasn't been read successfully for this long is greyed out. */
const HEALTHY_DAYS = 3;

export default function CompaniesPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-lg font-semibold tracking-tight">Companies</h1>
      <p className="mt-1 mb-6 text-sm text-muted-foreground">
        Every company whose careers page yoink reads each day.
      </p>
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading companies…</p>}>
        <CompanyList />
      </Suspense>
    </div>
  );
}

async function CompanyList() {
  const companies = await getCompanies();
  await io(); // health depends on today's date
  const now = new Date();

  if (companies.length === 0) return <p className="text-sm text-muted-foreground">No companies yet.</p>;

  return (
    <ul className="divide-y rounded-lg border">
      {companies.map((c) => {
        const healthy = c.lastOkAt !== null && daysAgo(c.lastOkAt, now) <= HEALTHY_DAYS;
        return (
          <li key={c.slug} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
            <div className={cn("min-w-0 flex-1", !healthy && "opacity-50")}>
              <Link href={`/companies/${c.slug}`} className="font-medium hover:underline hover:underline-offset-4">
                {c.name}
              </Link>
              <div className="text-xs text-muted-foreground">
                {c.lastOkAt ? `Last checked OK ${formatDate(c.lastOkAt)}` : "Not checked yet"}
                {c.lastOkAt && !healthy && " · not read successfully lately"}
              </div>
            </div>
            <span className="text-sm text-muted-foreground tabular-nums">
              {c.openJobs} {c.openJobs === 1 ? "job" : "jobs"}
            </span>
            <a
              href={c.careersUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              Careers page <ExternalLinkIcon className="size-3.5" />
            </a>
          </li>
        );
      })}
    </ul>
  );
}
