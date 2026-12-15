# yoink — Technical Design

Version 2, Dec 1, 2026. Changed from v1: scraping is now two stages, a daily **list stage** that only finds jobs and a once-per-job **detail stage** that opens each job's own page and classifies it from the full ad. Dec 7, 2026: companies are IT companies hiring in Slovenia, Slovenian or not, and an EU-only job is no longer shown (migration `eu_remote_not_in_slovenia` cleared `inSlovenia` on stored ones). Dec 10, 2026: the site is live at `yoink-jobs.netlify.app`.

## Overview and goals

A free, public website that reads the careers pages of ~60 IT companies hiring in Slovenia, Slovenian or not (more are added from suggestions via the contact form), every day and shows their open jobs in Slovenia in one place, as if someone had browsed every careers page by hand, and clicked into every job. Each company's careers page is the only source, and every job links straight back to the company's own ad.

**Goals**

- One list of the newest jobs in Slovenia across all tracked companies, sorted by first-seen date.
- All groups by default; an Area filter narrows to Engineering, Design, Product & Delivery, IT Operations or Business.
- Filter by category, seniority, work mode and city.
- New jobs show up within 24 hours of appearing on a careers page.
- Every job is kept forever (open, closed or stale) so statistics are possible later.
- Runs at €0/month apart from a few cents of LLM calls a day.

**Non-goals (v1)**

- No ATS feeds, job boards (MojeDelo, Zaposlitev.net, LinkedIn) or other aggregators. Careers pages only.
- No jobs located outside Slovenia.
- No user accounts, no applying through the site, no monetization.
- No full republished job descriptions.
- No text search.

**Scale assumptions**

- ~60 companies, with more added from suggestions via the contact form; designed for up to 500.
- Roughly 150–300 open jobs at any time (about 3 per company), usually a few new per day, up to ~20 on busy days.
- Low traffic: hundreds to a few thousand visits a day.

## Architecture

Three parts, no always-on server: a daily scraper job, a Postgres database and a cached website. The scraper has two stages.

```
companies.yaml ──► LIST STAGE (daily, every company)
                     Playwright renders the careers page (+ load more / pagination)
                     hash unchanged? → just mark jobs as still seen, done
                     changed? → LLM finds jobs: { title, url, listedLocation }
                          │
                          ▼  new jobs only (not listed as clearly outside Slovenia)
                   DETAIL STAGE (once per job, on first sight)
                     Playwright opens the job's own page (or its section / PDF)
                     LLM classifies from the full ad: category, seniority,
                     workMode, cities, countries, summary
                          │
                          ▼
                    Neon Postgres ──reads──► Next.js site (Netlify, cached pages)
                          ▲                         ▲
                          └── lifecycle rules       └── revalidate webhook after each run
```

Why two stages: careers list pages usually show a title and at most a location. Seniority, work mode, and often the real category exist only in the job's own ad. The list stage is cheap and runs daily; the expensive detail stage runs once per job, ever.

## Hosting and cost

No server is needed. Each part runs on a free tier, and the only ongoing cost is LLM calls.

| Part     | Runs on                                                                     | Free-tier fit                                                                                                                            |
| -------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Scraper  | GitHub Actions workflow, started daily at 04:00 UTC by a Netlify scheduled function (`workflow_dispatch`) | Normal days: list stage ~10–15 min + detail stage for 2–20 new jobs ~1–5 min                                                             |
| Database | Neon Postgres via Prisma                                                    | 1 GB storage and 100 CU-hours per project a month; scales to zero after 5 min idle                                                       |
| Website  | Next.js on Netlify, at `yoink-jobs.netlify.app`                                  | Free plan; pages are cached, so the database is barely touched                                                                           |
| LLM      | `claude-haiku-5-5` via the Vercel AI SDK (`generateText` + `Output.object`) | Changed list pages (~5–15 calls) + new jobs (~2–20 calls) a day: cents                                                                   |

**First run (backfill):** every open job needs a detail fetch, roughly 150–300 pages. Run it locally once (`pnpm scrape`) rather than in Actions. Expect well under €1 of LLM cost.

Secrets and settings (`DATABASE_URL`, `LLM_MODEL`, `ANTHROPIC_API_KEY`, `REVALIDATE_TOKEN`, `SITE_URL`, `DISCORD_WEBHOOK_URL`, as in `.env.example`, plus `GITHUB_DISPATCH_TOKEN` on Netlify only) live in `.env` locally, GitHub Actions secrets and Netlify environment variables, never in the repo. On Netlify, Next.js runs through its adapter, so confirm early in Phase 2 that on-demand revalidation from the webhook works there.

## Job taxonomy and location rule

Every job gets one group, one category, a seniority, a work mode and a location. The LLM picks the category from the full ad; the group is derived from the category in code. It never guesses: anything unclear becomes General or Unspecified.

| Group              | Categories                                                                                                                                                                                                                  | On the site      |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| Engineering        | Frontend · Backend · Full-stack · Mobile · General · DevOps / Cloud / Platform · Data Engineering · Data Science / ML / AI · Data Analytics / BI · QA / Test Automation · Security · Embedded / Hardware · Game Development | Shown            |
| Design             | UX/UI & Product Design · Graphic / Visual / Brand · Motion / 3D / Game Art                                                                                                                                                  | Shown            |
| Product & Delivery | Product Manager · Product Owner · Project / Delivery Manager · Scrum Master / Agile Coach                                                                                                                                   | Shown            |
| IT Operations      | IT Support / Helpdesk · Sysadmin / Network                                                                                                                                                                                  | Shown            |
| Business           | Sales · Marketing · HR · Finance · Customer Success · Operations · Other                                                                                                                                                    | Shown            |

**Classification rules**

- General: only when the full ad doesn't point to a part of the stack. With the detail page available, this should be rare.
- Full-stack: only when the ad says full-stack or asks for both frontend and backend work.
- A team or domain named in the title or ad ("Data team", "Platform") decides the category.
- Technology hints: React / Angular / Vue → Frontend · iOS / Android / Flutter / React Native → Mobile · Java / .NET / PHP / Python / Go / Node without frontend work → Backend · Drupal / WordPress → Backend.
- Hardware, electronics, PCB, schematic or HW layout design and development → Embedded / Hardware, never UX/UI. UX/UI is only for designing the user interface and user experience of software products.
- Engineering Manager, CTO and Head of Engineering go under Engineering with seniority Manager.

**Seniority:** Student / Intern · Junior · Mid · Senior · Lead / Principal · Manager · Unspecified. Student covers študentsko delo ads. Years of experience in the ad may decide it (0–2 junior, 2–5 mid, 5+ senior) only when the ad gives no explicit level.

**Work mode:** On-site · Hybrid · Remote · Unspecified.

**Location rule:** a job is shown only if Slovenia is one of its locations. "Remote, Slovenia" is shown. "Remote (EU)" is shown only if the ad also names Slovenia or a Slovenian city (countries `["SI","EU"]`); an EU-only job is not. Jobs located only abroad or only EU-wide are stored but never shown. World regions are explicit locations outside Slovenia, stored in `countries` as `APAC`, `EMEA`, `LATAM` or `NORAM` (North America): "APAC, Remote" is `["APAC"]`, never the inferred `["SI"]`. EMEA counts as including Slovenia only if the ad names Slovenia or a Slovenian city (`["SI","EMEA"]`).

**Location priority** (pure function `resolveLocation`, unit-tested): the detail page's job location wins, then the list page's `listedLocation`, then the default `countries = ["SI"]`, `locationInferred = true`, no cities. Office lists, footers and a page-wide address never count as a job's location.

## Data model

Five tables. Companies live in `scraper/companies.yaml` and are synced to the database at the start of each run.

```yaml
- slug: celtra
  name: Celtra
  careersUrl: https://celtra.com/careers
  enabled: true
  maxPages: 20 # optional, default 20: list pages or "Load more" batches to read
  # optional, only when pagination detection fails; one of:
  # pagination: { nextSelector: "button.more-jobs" }
  # pagination: { urlParam: "page" }
```

```prisma
enum JobStatus    { OPEN CLOSED STALE }
enum DetailStatus { PENDING DONE FAILED SKIPPED }

model Company {
  id          Int      @id @default(autoincrement())
  slug        String   @unique
  name        String
  careersUrl  String
  enabled     Boolean  @default(true)
  jobs        Job[]
  snapshots   PageSnapshot[]
  runs        ScrapeRun[]
}

model Job {
  id               Int          @id @default(autoincrement())
  companyId        Int
  company          Company      @relation(fields: [companyId], references: [id])
  fingerprint      String       // see "Job identity (fingerprint)"
  title            String       // as published on the careers page
  url              String       // the job's own ad, or the careers page if there is none
  listedLocation   String?      // raw location text from the list page, if any

  // filled by the detail stage
  detailStatus     DetailStatus @default(PENDING)
  detailAttempts   Int          @default(0)
  detailFetchedAt  DateTime?
  group            String?      // engineering | design | product | it_ops | business
  category         String?
  seniority        String?      // student | junior | mid | senior | lead | manager | unspecified
  workMode         String?      // onsite | hybrid | remote | unspecified
  cities           String[]     // as written, e.g. ["Ljubljana", "Maribor"]; empty when unknown
  countries        String[]     // e.g. ["SI"], ["SI","HR"], ["EU"], ["APAC"]
  locationInferred Boolean      @default(false)
  inSlovenia       Boolean      @default(false) // result of the location rule; only true rows are shown
  summary          String?      // our own one-liner in English, never copied text
  classifierVersion Int         @default(0) // CLASSIFIER_VERSION that classified this row; 0 = not classified yet

  // lifecycle
  status           JobStatus    @default(OPEN)
  missedRuns       Int          @default(0)
  firstSeenAt      DateTime     @default(now())
  lastSeenAt       DateTime
  closedAt         DateTime?

  @@index([companyId, fingerprint])
  @@index([status, inSlovenia, firstSeenAt])
  @@index([detailStatus])
}

model PageSnapshot {
  id          Int      @id @default(autoincrement())
  companyId   Int
  company     Company  @relation(fields: [companyId], references: [id])
  contentHash String
  fetchedAt   DateTime @default(now())
}

model ScrapeRun {
  id            Int      @id @default(autoincrement())
  companyId     Int
  company       Company  @relation(fields: [companyId], references: [id])
  startedAt     DateTime
  status        String   // unchanged | updated | failed | empty
  jobsFound     Int
  jobsNew       Int
  jobsClosed    Int
  detailsDone   Int
  detailsFailed Int
  error         String?
}
```

A job is shown on the site only when `status != CLOSED`, `inSlovenia = true` and `detailStatus` is `DONE` or `FAILED` (failed ones are classified from the title alone, see below). No personal data is stored. Raw HTML isn't kept, only hashes. Group and category are plain strings, so categories can change without a migration.

## Scraping pipeline

One generic pipeline for every company, no per-site code. If a page truly needs special handling, it gets a small option in `companies.yaml` (e.g. `loadMoreSelector`), never custom code.

### List stage (daily, every company)

1. **Load config.** Sync `companies.yaml` into `Company`.
2. **Render.** Open the careers URL in Playwright. Remove cookie banners, wait until the page settles, then expand the list until no new links appear, reading at most `maxPages` pages or batches (20 by default, configurable per company in `companies.yaml`). Collect the visible text of the main content plus every link (`text`, `href`), without nav or footer.
   - **Collect, then combine.** Each page or batch is collected as it loads, and all of them are combined at the end, because some pagination replaces the list instead of appending to it.
   - **Pagination types:** Load more / Show all (clicked until the button is gone or adds nothing new); infinite scroll; numbered pages, Next and `?page=N` links; department or city tabs (select "All" if there is one, otherwise click each tab and collect it).
   - **Button detection** in Slovenian and English: "Load more", "Show all", "Next", "Naloži več", "Prikaži več", "Prikaži vse", "Naprej", "Naslednja", plus `rel="next"`.
   - **Per-company overrides** in `companies.yaml`, next to `maxPages`, only when detection fails: `pagination: { nextSelector: "…" }` (the control that loads the next page or batch) or `pagination: { urlParam: "page" }` (load `?page=2`, `?page=3`, … directly).
3. **Embedded job boards.** If the jobs live in an iframe (many careers pages embed a widget), read the iframe's content the same way. This is still the careers page as a visitor sees it, not an ATS API.
4. **Change check.** The hash covers the combined result of all pages. Normalize the text and link list (collapse whitespace, strip relative dates like "posted 3 days ago") and hash it. If it matches the last `PageSnapshot`: record `unchanged`, extend `lastSeenAt` on that company's open jobs, skip to the next company.
5. **Find jobs.** Send the text and links to the LLM: `{ jobs: [{ title, url, listedLocation | null }] }`. The prompt asks only for real job openings, each with the link that opens that job. Not jobs: open applications, talent networks and "send us your CV" blocks, including role-specific ones like "Senior ML Engineer - Open Application" or "Join our Software Engineer Talent Network"; blog posts; department pages. If a job has no own link, `url` is the careers page plus the job's anchor if there is one.
   - **Jobs without a link of their own** (the URL is the careers page itself, e.g. a card or "More" button that opens the ad by script): click the job's control on the rendered page and record the URL the browser tries to open, at most 30 clicks per company. While clicking, no request reaches the site: navigations get a local `204 No Content` (the page stays as it is), everything else is aborted, and `history.pushState`/`replaceState` only record the URL. A URL is kept only if it passes the same domain check as step 6, isn't the careers page, and isn't shared with another clicked job; otherwise the job keeps the careers page.
6. **Validate.** Keep only URLs on the company's domain, a subdomain, or a host linked from the careers page (embedded boards). Drop exact duplicates (same title, city and URL). A run where the job count falls from more than 3 to 0 is marked `failed`; the old jobs stay open.
7. **Upsert.** Match by fingerprint and apply the lifecycle rules. New jobs get `detailStatus = PENDING`, unless `listedLocation` is clearly outside Slovenia (it names a foreign country, a well-known foreign city or a region without Slovenia such as APAC, LATAM or North America, and nothing Slovenian, EU-wide, EMEA or several locations): then `SKIPPED`, `inSlovenia = false`, and no detail fetch.

### Detail stage (once per job)

8. **Pick jobs.** All jobs with `detailStatus = PENDING` and `detailAttempts < 3`.
9. **Get the ad text.**
   - **Normal URL:** render it with Playwright, take the main content text.
   - **Same-page anchor** (e.g. Celtra's `#op-123`): use that job's section of the list page; if the section is collapsed, click it open first. No extra request.
   - **PDF:** download it and extract the text.
   - Requests to the same host run one at a time with a 1–2 s pause.
10. **Classify.** Send the title, `listedLocation` and the ad text to the LLM: `{ category, seniority, workMode, location: { cities, countries } | null, summary }`. The prompt holds the taxonomy, the classification rules and the location rule, and forbids contact details.
11. **Resolve and save.** Derive `group` from `category`, run `resolveLocation`, set `inSlovenia`, set `detailStatus = DONE`, `detailFetchedAt` and `classifierVersion`.
12. **Failures.** On a fetch error or an LLM error caused by the job (e.g. an invalid response), increase `detailAttempts`; the job is retried on the next run. A transient LLM error (API unreachable, timeout, overloaded/5xx) doesn't count as an attempt: the job stays `PENDING` and is retried on the next run. After 3 failed attempts: `detailStatus = FAILED`, and the job is classified from its title and `listedLocation` alone, so it still appears on the site.

### Publish

13. Record each `ScrapeRun`, then call the site's revalidate webhook.

**Fetch etiquette:** one list-page load per company per day, plus one request per new job (once, ever). A `JobBot/1.0 (+https://yoink-jobs.netlify.app/bot)` User-Agent, robots.txt checked before every fetch, one request at a time per host with a short pause, a 45-second timeout and 1 retry.

**Reclassifying:** when the classifier changes, `CLASSIFIER_VERSION` is bumped and `pnpm reclassify [--slug …]` re-fetches and re-labels open and stale jobs classified by an older version, with the same fetch etiquette. If a re-fetch fails, a DONE job keeps its old labels.

## Job lifecycle

No job is ever deleted. Status changes only through these rules, and the three timestamps keep the full history.

| Status | Enters when                                                                        | On the site                              |
| ------ | ---------------------------------------------------------------------------------- | ---------------------------------------- |
| Open   | First seen on a careers page                                                       | Listed (once details are done or failed) |
| Stale  | Still listed, but first seen more than 6 months ago                                | Listed with an "old posting" badge       |
| Closed | Missing from 2 successful list runs in a row (`missedRuns = 2`); `closedAt` is set | Hidden                                   |

- **Reappears within 30 days of closing:** the same row goes back to Open (or Stale), `closedAt` is cleared, and details are not fetched again.
- **Reappears after 30 days:** a new posting, a new row, a new detail fetch.
- **Failed list runs** don't count as misses, so a broken page never closes jobs.

### Job identity (fingerprint)

A job's fingerprint is a hash of:

- **with a job-specific URL:** the company, the normalized title (Unicode NFC, whitespace collapsed, lowercased) and the normalized URL. The location is left out, so a reworded `listedLocation` keeps the same row.
- **without one:** the company, the normalized title and `listedLocation` (the whole text, normalized the same way; empty if none).

A URL is job-specific when it isn't the careers page itself and no other job on the same page shares it. Normalizing means lowercasing the host, dropping `www.`, a trailing slash and tracking parameters (`utm_*`, `gclid`, `fbclid`), and keeping the path, other query parameters and the fragment (e.g. `#op-123`).

**URL-change fallback:** within one successful run, for each company + normalized title + city, if exactly one open job went missing and exactly one new fingerprint appeared, they are the same job: the row keeps its history and details, and gets the new URL and fingerprint.

This supports later stats such as days open per job, hiring volume by company and category, and seasonality.

## Frontend

A small Next.js (App Router) site styled with shadcn/ui and Tailwind: neutral, clean, unbranded, light and dark themes. Server components read Postgres through Prisma; pages stay cached until the revalidate webhook fires.

| Route               | Shows                                                                                               |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| `/`                 | Home: what yoink is and isn't, live numbers, the newest jobs, and links to Jobs and Companies       |
| `/jobs`             | Open jobs in Slovenia, newest first, grouped into Today, This week and Older                        |
| `/companies`        | Every tracked company with its open job count, last successful check and a link to its careers page |
| `/companies/[slug]` | One company's open jobs, like a copy of its careers page, plus "View careers page"                  |
| `/about`            | What the site is, how it works, how a company can ask to be removed (links to `/contact`), and the bot page |
| `/contact`          | The contact form: remove my company, suggest a company, report a problem, feedback, something else  |
| `/api/revalidate`   | POST with a secret token, called by the scraper after each run                                      |

**Layout:** a filter sidebar on desktop that becomes a sheet on mobile, and the job list on the right.

**Filters:** area (group; none selected means all, like every filter), category, seniority, work mode and city, in URL query params (`?cat=frontend&mode=remote`). A job matches the city filter if any of its `cities` matches. No text search in v1.

**Job row:** the title as published, company, category badge, cities and work mode, our one-line summary, "first seen 3 days ago", and an "old posting" badge when stale. Clicking opens the company's own ad. No job detail page on our side.

**Contact form:** one Netlify form, `contact`, and no email address anywhere on the site. A "What's this about?" select decides which fields show (remove my company, suggest a company, report a problem, feedback, something else); fields that mean the same thing share a name across topics (`web/src/lib/contact.ts`). Netlify detects forms at deploy time from static HTML, so a hidden copy with every field lives in `web/public/__forms.html`, and the page POSTs to that file (a test keeps the two in sync). Spam is caught by a honeypot field and Netlify's own filter. Netlify emails each submission to the owner, and the event-triggered function `web/netlify/functions/submission-created.mts` posts each verified (non-spam) submission to a Discord channel via `DISCORD_WEBHOOK_URL`: one embed with the subject, topic and every filled field, cut to Discord's limits, with mentions disabled (formatting in `web/src/lib/discord.ts`, unit-tested). Netlify's IP, user agent and referrer are not forwarded. A missing env var or a Discord error is only logged; the submission is already saved. A removal request asks for a work email on the company's domain, which is emailed to confirm the request before the company is disabled.

**Language:** nothing is translated. Titles, cities and links stay as published. UI, filter labels and our summary are in English.

## Compliance and good citizenship

Not legal advice: get a lawyer's view if the project grows or ever makes money.

- **Sources:** companies' own careers pages and the job pages they link to. Never job boards or other aggregators.
- **Content:** title, location, work mode, our own summary and a link. No copied descriptions, no logos. Ad text is used only to classify and is not stored.
- **Personal data:** none taken from ads. No accounts, no cookie banner. Contact form submissions are kept only in Netlify Forms, the notification emails and the Discord channel, never in our database.
- **Analytics:** cookieless page views with Umami Cloud, loaded and sent through our own domain at `/stats` (proxied to `cloud.umami.is`), counted only on `yoink-jobs.netlify.app`. No custom events and no cookies, so no consent banner.
- **Bot behaviour:** robots.txt respected, one list load per company per day, one fetch per job ever, one request at a time per host, an honest User-Agent pointing to `/bot`.
- **Opt-out:** a removal request through the contact form on `/contact` (linked from `/about`), confirmed by email to an address on the company's domain. Removal = `enabled: false` and hiding that company's jobs, within 48 hours of confirmation.
- **Accuracy note:** listings are copied automatically and can be out of date; the company's ad is authoritative.

## Monitoring and failure handling

The main risk is silent breakage. Every run records a `ScrapeRun` per company, and the workflow posts a summary.

- **Run summary:** companies checked, unchanged, updated, failed and empty; new and closed jobs; details done and failed.
- **Alert:** the workflow fails (and GitHub emails you) if any company has failed 3 days in a row, more than 10% of companies failed in one run, or at least 3 detail fetches failed and they were more than 20% of the run's detail fetches.
- **Database errors:** transient ones (timeouts, dropped connections, Neon waking up) are retried 3 times with backoff (1, 2, 4 s). A company or job that still fails is logged and recorded as failed if the database is reachable, and the run goes on. A failed write after a successful classification doesn't count as a detail attempt, and neither does a transient LLM error (step 12); the job stays pending, but still counts as a failed detail in the run summary and alerts. `DATABASE_URL` is Neon's pooled connection string; the connect timeout (15 s) is set in code, since node-postgres ignores `connect_timeout` in the URL.
- **Health on `/companies`:** "last checked OK" per company; a stale one is greyed out.
- **Schedule:** the run is started daily at 04:00 UTC by the Netlify scheduled function `web/netlify/functions/trigger-scrape.mts`, which dispatches the workflow via `workflow_dispatch` using `GITHUB_DISPATCH_TOKEN`. If the dispatch fails (missing token, failed request or any answer other than 204), it posts a one-line alert to Discord via `DISCORD_WEBHOOK_URL` ("⚠️ yoink: couldn't start the daily scrape (GitHub status N)", never the token) and shows as failed in the Netlify function logs.
- **Heartbeat:** the Netlify scheduled function `web/netlify/functions/scrape-heartbeat.mts` runs daily at 10:00 UTC and reads the newest `ScrapeRun.startedAt` (any status). If there is none, or it is 26 hours old or more, it posts "⚠️ yoink: no scrape in N hours (last run: <UTC time>)" to Discord via `DISCORD_WEBHOOK_URL`, with mentions disabled (text in `web/src/lib/discord.ts`, unit-tested); otherwise it only logs. A database or Discord error is logged and thrown, so the run shows as failed in the Netlify function logs.
- **Spot-check:** weekly, compare 5 random companies with their live careers pages, and open 5 random jobs to check their category and seniority.

## Roadmap

See `docs/build-plan.md` for the step-by-step version.

1. **Phases 1–2: done.** Scraper, daily run and the site on Netlify.
2. **Contact form with "suggest a company": done.**
3. **Next:** Slovenian UI, statistics from stored jobs.
4. **Maybe later:** pagination on `/jobs` (infinite scroll, cursor-based), only if the page gets too slow. At ~300 jobs the full list is fine (~120 KB gzipped) and browser find covers every job.
