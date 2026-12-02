import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExternalLinkIcon } from "lucide-react";
import { JobList } from "@/components/job-list";
import { buttonVariants } from "@/components/ui/button";
import { getCompanies, getVisibleJobs } from "@/lib/jobs";

export async function generateMetadata({ params }: PageProps<"/companies/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const company = (await getCompanies()).find((c) => c.slug === slug);
  return { title: company?.name ?? "Company" };
}

export default function CompanyPage({ params }: PageProps<"/companies/[slug]">) {
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/companies" className="text-sm text-muted-foreground hover:text-foreground">
        ← All companies
      </Link>
      <Suspense fallback={<p className="mt-4 text-sm text-muted-foreground">Loading…</p>}>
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
      <div className="mt-4 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight">{company.name}</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {jobs.length} open {jobs.length === 1 ? "job" : "jobs"} in Slovenia
          </p>
        </div>
        <a
          href={company.careersUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          View careers page <ExternalLinkIcon />
        </a>
      </div>
      {jobs.length > 0 ? (
        <JobList jobs={jobs} now={now} showCompany={false} />
      ) : (
        <p className="rounded-lg border border-dashed px-4 py-10 text-center text-sm text-muted-foreground">
          No open jobs right now.
        </p>
      )}
    </>
  );
}
