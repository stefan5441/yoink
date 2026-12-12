import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRightIcon, CheckIcon, XIcon } from "lucide-react";
import { JobRow } from "@/components/job-row";
import { GITHUB_URL } from "@/components/github";
import { buttonVariants } from "@/components/ui/button";
import { lastRunLabel } from "@/lib/dates";
import { homeStats, type AreaCount } from "@/lib/home";
import { getCompanies, getLastRun, getVisibleJobs } from "@/lib/jobs";
import { GROUP_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

/**
 * The home page: what yoink is, live numbers, the newest jobs, and the way into /jobs and /companies.
 * The one page allowed a larger headline and a bit more room (docs/ui-guidelines.md, Home page).
 */
export default function HomePage() {
  return (
    <div className="flex flex-col gap-12 pb-12">
      <Intro />
      <Suspense fallback={<LiveSkeleton />}>
        <Live />
      </Suspense>
      <IsIsnt />
      <HowItWorks />
      <SideProject />
      <Destinations />
    </div>
  );
}

const PANEL = "rounded-lg border bg-card shadow-[var(--card-shadow,none)]";
const H2 = "text-xl font-medium text-foreground";
const LINK =
  "rounded-sm text-brand underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2";
const CTA = "h-11 gap-2 px-4 text-sm";

const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

function Intro() {
  return (
    <section className="flex flex-col items-start gap-6 pt-6 md:pt-12">
      <h1 className="max-w-3xl text-4xl leading-[1.1] font-semibold tracking-tight text-balance md:text-5xl">
        Every open IT job in Slovenia, straight from the companies&apos; own careers pages.
      </h1>
      <p className="max-w-2xl text-base text-subtle-foreground">
        yoink checks the careers pages of IT companies hiring in Slovenia every day and lists the jobs based
        here. No job board in between, no reposts, no sign-up.
      </p>
      <Suspense fallback={<IntroButtons />}>
        <IntroButtonsWithCounts />
      </Suspense>
    </section>
  );
}

async function IntroButtonsWithCounts() {
  const [jobs, companies] = await Promise.all([getVisibleJobs(), getCompanies()]);
  return <IntroButtons jobs={jobs.length} companies={companies.length} />;
}

function IntroButtons({ jobs, companies }: { jobs?: number; companies?: number }) {
  return (
    <div className="flex flex-wrap gap-3">
      <Link href="/jobs" className={buttonVariants({ className: CTA })}>
        <span className="tabular-nums">Browse {jobs ? count(jobs, "job", "jobs") : "jobs"}</span>
        <ArrowRightIcon aria-hidden />
      </Link>
      <Link href="/companies" className={buttonVariants({ variant: "outline", className: cn(CTA, "bg-card shadow-[var(--control-shadow,none)]") })}>
        <span className="tabular-nums">See all {companies ? count(companies, "company", "companies") : "companies"}</span>
      </Link>
    </div>
  );
}

/** Everything that depends on today's data: the numbers, the newest jobs and the areas. */
async function Live() {
  const [jobs, companies, lastRun] = await Promise.all([getVisibleJobs(), getCompanies(), getLastRun()]);
  await io(); // "this week" and "today" depend on the request time
  const now = new Date();
  const stats = homeStats(jobs, now);

  return (
    <>
      <section aria-label="yoink in numbers" className={cn(PANEL, "grid grid-cols-2 lg:grid-cols-4")}>
        <Stat label="open jobs" value={stats.openJobs.toLocaleString("en-US")} />
        <Stat label="companies" value={companies.length.toLocaleString("en-US")} />
        <Stat label="new this week" value={stats.newThisWeek.toLocaleString("en-US")} />
        <Stat
          label="last checked"
          small
          value={
            lastRun ? (
              <span className="inline-flex items-center gap-2">
                <span aria-hidden className="size-2 shrink-0 rounded-full bg-muted-foreground" />
                {lastRunLabel(lastRun, now)}
              </span>
            ) : (
              "not yet"
            )
          }
        />
      </section>

      {jobs.length > 0 && (
        <>
          <section aria-labelledby="newest">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2 id="newest" className={H2}>
                {stats.newThisWeek > 0 ? "New this week" : "Latest jobs"}
              </h2>
              <SeeAll href="/jobs">See all jobs</SeeAll>
            </div>
            {/* Six on wider screens (two full rows), three on phones so the page doesn't turn into the list. */}
            <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 max-md:[&>li:nth-child(n+4)]:hidden">
              {jobs.slice(0, 6).map((job) => (
                <JobRow key={job.id} job={job} now={now} />
              ))}
            </ul>
          </section>

          <section aria-labelledby="areas">
            <div className="mb-4 flex items-baseline justify-between gap-4">
              <h2 id="areas" className={H2}>
                Jobs by area
              </h2>
            </div>
            <Areas areas={stats.areas} />
          </section>
        </>
      )}
    </>
  );
}

function Stat({
  label,
  value,
  small,
}: {
  label: string;
  value: React.ReactNode;
  /** For a value too long for a half-width cell on phones ("yesterday 13:47"): 16px there, and it may wrap
   * onto two lines on the narrowest screens. */
  small?: boolean;
}) {
  return (
    // 2×2 below 1024px, 4 across from there. Borders between cells: a left border on every cell but the first of
    // each row, a top border on the second row.
    <div className="flex min-w-0 flex-col gap-1 p-4 md:p-6 [&:nth-child(even)]:border-l max-lg:[&:nth-child(n+3)]:border-t lg:[&:not(:first-child)]:border-l">
      <span
        className={cn(
          "flex min-h-8 items-center font-semibold text-foreground tabular-nums",
          small ? "text-base leading-tight md:text-2xl" : "text-2xl whitespace-nowrap",
        )}
      >
        {value}
      </span>
      {/* Pinned to the bottom, so labels in a row line up when a value wraps. */}
      <span className="mt-auto text-meta text-muted-foreground">{label}</span>
    </div>
  );
}

/** One row per area with a bar for its share; each row opens /jobs filtered to that area. */
function Areas({ areas }: { areas: AreaCount[] }) {
  const max = Math.max(1, ...areas.map((a) => a.count));
  return (
    <ul className={cn(PANEL, "divide-y overflow-hidden")}>
      {areas.map(({ group, count: n }) => {
        const inner = (
          <>
            <span className="w-36 shrink-0 truncate text-sm font-medium sm:w-44">{GROUP_LABELS[group]}</span>
            <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-sm bg-muted">
              <span
                className="block h-full rounded-sm bg-subtle-foreground"
                style={{ width: `${(n / max) * 100}%` }}
              />
            </span>
            <span className="w-12 shrink-0 text-right text-meta text-muted-foreground tabular-nums">{n}</span>
          </>
        );
        const row = "flex min-h-11 items-center gap-4 px-6 py-3";
        return (
          <li key={group}>
            {n > 0 ? (
              <Link
                href={`/jobs?groups=${group}`}
                aria-label={`${GROUP_LABELS[group]}: ${count(n, "job", "jobs")}`}
                className={cn(
                  row,
                  "transition-colors duration-100 hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2",
                )}
              >
                {inner}
              </Link>
            ) : (
              <div className={cn(row, "text-muted-foreground")}>{inner}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function SeeAll({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-sm text-sm text-subtle-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 md:min-h-0"
    >
      {children}
      <ArrowRightIcon aria-hidden className="size-4" />
    </Link>
  );
}

/** Same heights as the real sections, so nothing shifts when the data arrives. */
function LiveSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-12">
      <div className={cn(PANEL, "grid grid-cols-2 lg:grid-cols-4")}>
        {["open jobs", "companies", "new this week", "last checked"].map((label) => (
          <Stat key={label} label={label} value={<span className="h-6 w-16 rounded-sm bg-muted" />} />
        ))}
      </div>
      <div>
        <span className="mb-4 block h-7 w-40 rounded-sm bg-muted" />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={cn(PANEL, "block h-52 max-md:nth-[n+4]:hidden")} />
          ))}
        </div>
      </div>
    </div>
  );
}

function IsIsnt() {
  return (
    <section aria-label="What yoink is and isn't" className="grid gap-6 md:grid-cols-2">
      <List
        title="What yoink is"
        icon={CheckIcon}
        items={[
          "The careers pages of IT companies hiring in Slovenia, local or not, checked every day so you don't have to.",
          "All their open jobs in one list.",
          "Used alongside MojeDelo, LinkedIn and Facebook groups. It replaces going through careers pages one by one.",
        ]}
      />
      <List
        title="What yoink isn't"
        icon={XIcon}
        items={[
          "A replacement for job boards, LinkedIn or Facebook groups.",
          "A job board scraper. It doesn't read MojeDelo, LinkedIn or Facebook groups.",
          "A replacement for the company's careers page. It shows only a category and a short summary, on purpose. For the full ad and to apply, go to the company's page.",
        ]}
      />
    </section>
  );
}

function List({
  title,
  icon: Icon,
  items,
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  items: string[];
}) {
  return (
    <div className={cn(PANEL, "p-6")}>
      <h2 className={cn(H2, "mb-4")}>{title}</h2>
      <ul className="flex flex-col gap-3 text-sm text-subtle-foreground">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const STEPS = [
  {
    title: "It reads careers pages",
    text: "Once a day, yoink opens each company's careers page and notes the jobs listed there.",
  },
  {
    title: "It sorts each new job",
    text: "The first time it sees a job, it opens the ad once to sort it by area, seniority, work mode and location, and writes a one-line summary in English.",
  },
  {
    title: "You apply at the source",
    text: "Titles are shown exactly as published, and every job links to the company's own ad.",
  },
];

function HowItWorks() {
  return (
    <section aria-labelledby="how">
      <h2 id="how" className={cn(H2, "mb-4")}>
        How it works
      </h2>
      <ol className="grid gap-6 md:grid-cols-3 md:gap-8">
        {STEPS.map((step, i) => (
          <li key={step.title} className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-card text-sm font-medium tabular-nums shadow-[var(--control-shadow,none)]"
              >
                {i + 1}
              </span>
              <h3 className="text-base font-medium">{step.title}</h3>
            </div>
            <p className="text-sm text-subtle-foreground">{step.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function SideProject() {
  return (
    <section aria-labelledby="side-project">
      <div className="flex max-w-2xl flex-col gap-4">
        <h2 id="side-project" className={H2}>
          A side project, not a business
        </h2>
        <p className="text-sm text-subtle-foreground">
          yoink is free and always will be. There are no ads, no accounts, no paid listings and no trackers.
          The code is open source under the MIT license, so anyone can{" "}
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
            read it on GitHub
          </a>
          .
        </p>
        <p className="text-sm text-subtle-foreground">
          Know a company that should be here, have an idea to make yoink better, or want your company
          removed?{" "}
          <Link href="/contact?topic=suggest" className={LINK}>
            Get in touch
          </Link>
          .
        </p>
      </div>
    </section>
  );
}

function Destinations() {
  return (
    <nav aria-label="Where to next" className="grid gap-6 md:grid-cols-2">
      <Destination href="/jobs" title="Jobs">
        All open jobs, newest first. Filter by area, category, seniority, work mode and city.
      </Destination>
      <Destination href="/companies" title="Companies">
        Every company yoink reads, how many jobs each has open, and a link to its careers page.
      </Destination>
    </nav>
  );
}

function Destination({ href, title, children }: { href: string; title: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        PANEL,
        "group flex flex-col gap-2 p-6 transition-[border-color,background-color,box-shadow] duration-100 hover:border-input hover:bg-[var(--card-hover,var(--hover))] hover:shadow-[var(--card-shadow-hover,none)] focus-visible:outline-2 focus-visible:outline-offset-2",
      )}
    >
      <span className="flex items-center gap-2 text-xl font-medium">
        {title}
        <ArrowRightIcon aria-hidden className="size-5 text-muted-foreground group-hover:text-foreground" />
      </span>
      <span className="text-sm text-subtle-foreground">{children}</span>
    </Link>
  );
}
