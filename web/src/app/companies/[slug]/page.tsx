import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowUpRightIcon } from "lucide-react";
import { JobList, JobListSkeleton } from "@/components/job-list";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { checkedLabel } from "@/lib/dates";
import { getCompanies, getVisibleJobs } from "@/lib/jobs";

export async function generateMetadata({ params }: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const company = (await getCompanies()).find((c) => c.slug === slug);
  return { title: company?.name ?? "Company" };
}

export default function CompanyPage({ params }: PageProps<"/companies/[slug]">) {
  return (
    <div>
      <Link
        href="/companies"
        className="mb-2 inline-flex min-h-11 items-center rounded-sm text-meta text-subtle-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 md:min-h-0"
      >
        ← All companies
      </Link>
      <Suspense fallback={<CompanySkeleton />}>
        <Company params={params} />
      </Suspense>
    </div>
  );
}

async function Company({ params }: Pick<PageProps<"/companies/[slug]">, "params">) {
  const { slug } = await params;
  const [companies, allJobs] = await Promise.all([getCompanies(), getVisibleJobs()]);
  const company = companies.find((c) => c.slug === slug);
  if (!company) notFound();

  const jobs = allJobs.filter((j) => j.companySlug === slug);
  await io(); // "now" is per request
  const now = new Date();

  return (
    <>
      <PageHeader
        title={company.name}
        description={
          <span className="tabular-nums">
            {jobs.length} open {jobs.length === 1 ? "job" : "jobs"} · {checkedLabel(company.lastOkAt, now)}
          </span>
        }
        action={
          <a
            href={company.careersUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: "outline", className: "h-11 md:h-8" })}
          >
            View careers page
            <ArrowUpRightIcon aria-hidden />
          </a>
        }
      />
      {jobs.length > 0 ? (
        <JobList jobs={jobs} now={now} showCompany={false} />
      ) : (
        <div className="flex flex-col items-center gap-2 border-y px-3 py-12 text-center text-sm">
          <p className="text-subtle-foreground">No open jobs at {company.name} right now.</p>
          <a
            href={company.careersUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-sm text-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 md:min-h-0"
          >
            Careers page
            <ArrowUpRightIcon aria-hidden className="size-3.5" />
          </a>
        </div>
      )}
    </>
  );
}

function CompanySkeleton() {
  return (
    <div aria-hidden>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="flex h-[30px] items-center">
            <span className="h-5 w-48 rounded-sm bg-muted" />
          </span>
          <span className="flex h-5 items-center">
            <span className="h-3 w-32 rounded-sm bg-muted" />
          </span>
        </div>
        <span className="h-11 w-40 rounded-md border md:h-8" />
      </div>
      <JobListSkeleton rows={4} />
    </div>
  );
}
