# yoink — Technical Design

Exported from the design doc, Nov 29, 2026.

## Overview and goals

A free, public website that reads the careers pages of about 100 Slovenian IT companies every day and shows their open jobs in one place, as if someone had browsed every careers page by hand. Each company's careers page is the only source, and every job links straight back to the company's own ad.

**Goals**

- One list of the newest jobs in Slovenia across all tracked companies, sorted by first-seen date.
- Engineering and Design jobs by default. Product & Delivery, IT Operations and Business jobs sit behind toggles.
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

- 100 companies at launch, with URLs provided by Stefan; designed for up to 500.
- Roughly 1,000–2,000 open jobs at any time, about 30–100 new per day.
- Low traffic: hundreds to a few thousand visits a day.

## Architecture

Three parts, no always-on server: a daily scraper job, a Postgres database and a cached website.

```
companies.yaml ──► Scraper (GitHub Actions, daily)
careers pages  ──►   Fetch: Playwright renders, takes text
                     Change check: hash vs yesterday, else stop
                     LLM extract + validate (only if changed)
                          │                         │
                          ▼                         │ revalidate webhook
                    Neon Postgres ──reads──► Next.js site (Netlify, cached pages)
```

Every company goes through the same path: Playwright renders the careers page, the text is hashed, and only pages that changed since yesterday go to the LLM. After each run, the scraper calls the site's revalidate webhook so pages rebuild once a day.

## Hosting and cost

No server is needed. Each part runs on a free tier, and the only ongoing cost is a few cents of LLM calls a month.

| Part | Runs on | Free-tier fit |
| --- | --- | --- |
| Scraper | GitHub Actions, scheduled workflow, daily at 05:00 | Private repo: 2,000 free minutes a month on GitHub Free; daily runs of 15–25 min use about 450–750 |
| Database | Neon Postgres via Prisma | 1 GB storage and 100 CU-hours per project a month; scales to zero after 5 min idle. Years of job rows fit easily |
| Website | Next.js on Netlify, at `yoink.netlify.app` | Free plan; pages are cached, so the database is barely touched |
| LLM extraction | A cheap structured-output model (Gemini Flash, Claude Haiku or GPT mini class) | Only changed pages: about 5–15 calls a day |

Secrets (`DATABASE_URL`, the LLM API key, `REVALIDATE_TOKEN`) live in GitHub Actions secrets and Netlify environment variables, never in the repo. On Netlify, Next.js runs through its adapter, so confirm early in Phase 2 that on-demand revalidation from the webhook works there.

## Job taxonomy and location rule

Every job gets one group, one category, a seniority, a work mode and a location. The LLM classifies each job; it never guesses, and anything unclear becomes General or Unspecified.

| Group | Categories | On the site |
| --- | --- | --- |
| Engineering | Frontend · Backend · Full-stack · Mobile · General · DevOps / Cloud / Platform · Data Engineering · Data Science / ML / AI · Data Analytics / BI · QA / Test Automation · Security · Embedded / Hardware · Game Development | Shown by default |
| Design | UX/UI & Product Design · Graphic / Visual / Brand · Motion / 3D / Game Art | Shown by default |
| Product & Delivery | Product Manager · Product Owner · Project / Delivery Manager · Scrum Master / Agile Coach | Behind a toggle |
| IT Operations | IT Support / Helpdesk · Sysadmin / Network | Behind a toggle |
| Business | Sales · Marketing · HR · Finance · Customer Success · Operations · Other | Behind a toggle |

**Classification rules**

- General: ads like "Software Developer" or "Razvijalec programske opreme" that don't name a part of the stack.
- Full-stack: only when the ad says full-stack or asks for both frontend and backend work.
- Engineering Manager, CTO and Head of Engineering go under Engineering with seniority Manager.

**Seniority:** Student / Intern · Junior · Mid · Senior · Lead / Principal · Manager · Unspecified. Student covers študentsko delo ads.

**Work mode:** On-site · Hybrid · Remote · Unspecified.

**Location rule:** a job is shown only if Slovenia is one of its locations. "Remote, Slovenia" is shown. "Remote (EU)" from a Slovenian company is shown for now, and may be removed later if it adds clutter. Jobs located only abroad are stored but never shown.

**Missing location:** every tracked company is Slovenian, so a job whose ad states no location of its own defaults to `countries = ["SI"]` with `locationInferred = true` and no city. Office lists, footers or a page-wide address don't count as a job's location. Inferred locations can be checked later, for example with the detail-page follow-up.

## Data model

Four tables. Companies live in a `scraper/companies.yaml` file in the repo, with URLs provided by Stefan, and are synced to the database at the start of each run.

```yaml
- slug: celtra
  name: Celtra
  careersUrl: https://celtra.com/careers
  enabled: true
```

```prisma
enum JobStatus { OPEN CLOSED STALE }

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
  id            Int        @id @default(autoincrement())
  companyId     Int
  company       Company    @relation(fields: [companyId], references: [id])
  fingerprint   String     // see "Job identity (fingerprint)" under Job lifecycle
  title         String     // as published on the careers page
  url           String     // the job's own ad, or the careers page if there is none
  group         String     // engineering | design | product | it_ops | business
  category      String
  seniority     String     // student | junior | mid | senior | lead | manager | unspecified
  workMode      String     // onsite | hybrid | remote | unspecified
  city          String?
  countries     String[]   // e.g. ["SI"], ["SI","HR"], ["EU"]
  locationInferred Boolean @default(false) // true when the ad gave no location and SI was assumed
  inSlovenia    Boolean    // result of the location rule; only true rows are shown
  summary       String?    // our own one-liner, never copied text
  status        JobStatus  @default(OPEN)
  missedRuns    Int        @default(0)
  firstSeenAt   DateTime   @default(now())
  lastSeenAt    DateTime
  closedAt      DateTime?
  @@index([companyId, fingerprint])
  @@index([status, inSlovenia, firstSeenAt])
}

model PageSnapshot {
  id          Int      @id @default(autoincrement())
  companyId   Int
  company     Company  @relation(fields: [companyId], references: [id])
  contentHash String
  fetchedAt   DateTime @default(now())
}

model ScrapeRun {
  id          Int      @id @default(autoincrement())
  companyId   Int
  company     Company  @relation(fields: [companyId], references: [id])
  startedAt   DateTime
  status      String   // unchanged | updated | failed | empty
  jobsFound   Int
  jobsNew     Int
  jobsClosed  Int
  error       String?
}
```

No personal data is stored: contact names, emails and phone numbers are dropped during extraction. Raw page HTML isn't kept, only its hash. Group and category are stored as plain strings, so Stefan can rename or add categories without a migration.

## Scraping pipeline

One pipeline for every company, with no per-site code. The LLM is called only when a careers page's text changed since yesterday.

1. **Load config.** Sync `companies.yaml` into the `Company` table.
2. **Render (about 5 pages at a time).** Open the careers URL in Playwright, accept or remove cookie banners, wait until the page settles, then click "Load more" or scroll if the list is paginated. Pull the visible text and links from the main content, without nav or footer.
3. **Change check.** Normalize the text (collapse whitespace, strip relative dates like "posted 3 days ago") and hash it. If it matches the last `PageSnapshot`, record the run as `unchanged`, extend `lastSeenAt` on that company's open jobs, and stop.
4. **Extract and classify.** Send the text and links to the LLM with a strict schema (Zod plus structured output): `{ jobs: [{ title, url, category, seniority, workMode, city, countries, locationInferred, summary }] }`. The group is derived from the category in code. The prompt holds the taxonomy, the classification rules and the location rule. It returns every job on the page, including non-IT and non-Slovenian ones, with no contact details, and an empty array if the page lists no jobs.
5. **Follow-up (only when needed).** If the list page has titles but no location or seniority, open each job's detail page or PDF and fill the gaps in a second, smaller LLM call.
6. **Validate.** Drop URLs that aren't on the company's domain or a page linked from its careers page, and drop duplicate titles. A run where the job count falls from more than 3 to 0 is marked `failed`, and the old jobs stay open, since a broken page is likelier than a hiring freeze.
7. **Upsert and update lifecycle.** Match by fingerprint and apply the rules in Job lifecycle below.
8. **Publish.** Record each `ScrapeRun`, then call the site's revalidate webhook.

**Fetch etiquette:** one request per page per day, a `JobBot/1.0 (+https://yoink.netlify.app/bot)` User-Agent, robots.txt checked before every fetch, a 45-second timeout and 1 retry.

## Job lifecycle

No job is ever deleted. Status changes only through these rules, and the three timestamps keep the full history for later statistics.

| Status | Enters when | On the site |
| --- | --- | --- |
| Open | First seen on a careers page | Listed |
| Stale | Still listed, but first seen more than 6 months ago | Listed with an "old posting" badge |
| Closed | Missing from 2 successful runs in a row (`missedRuns = 2`); `closedAt` is set | Hidden |

- **Reappears within 30 days of closing:** the same row goes back to Open (or Stale), and `closedAt` is cleared.
- **Reappears after 30 days:** it counts as a new posting and gets a new row.
- **Failed runs** don't count as misses, so a broken page never closes jobs.

### Job identity (fingerprint)

A job's fingerprint is a hash of:

- the company,
- the normalized title (Unicode NFC, whitespace collapsed, lowercased),
- the city (lowercased, empty if none), and
- the normalized URL, **only when the URL is job-specific**.

A URL is job-specific when it isn't the careers page itself (the fallback used when an ad has no link of its own) and no other job on the same page shares it. Normalizing a URL means lowercasing the host, dropping `www.`, a trailing slash and tracking parameters (`utm_*`, `gclid`, `fbclid`), and keeping the path, other query parameters and the fragment, since some widgets identify jobs only by fragment (e.g. `#op-123`).

Including the URL keeps two openings with the same title in the same city apart, such as two "Senior Software Engineer" roles in different teams. Jobs without a job-specific URL are fingerprinted without one.

**URL-change fallback:** a company can change its ad URLs (a new ATS, new IDs) without changing the job. So within one successful run, for each company + normalized title + city, if exactly one open job went missing and exactly one new fingerprint appeared, they are treated as the same job. The existing row keeps its history and gets the new URL and fingerprint, with no new row and no miss. If the numbers on either side differ, the normal rules apply.

This supports later stats such as days open per job, hiring volume by company and category, and seasonality.

## Frontend

A small Next.js (App Router) site styled with shadcn/ui and Tailwind: neutral, clean and unbranded, with light and dark themes. Server components read Postgres through Prisma, and pages stay cached until the scraper's revalidate webhook fires.

| Route | Shows |
| --- | --- |
| `/` | Open jobs in Slovenia, newest first, grouped into Today, This week and Older |
| `/companies` | Every tracked company with its open job count, last successful check and a link to its careers page |
| `/companies/[slug]` | One company's open jobs, like a copy of its careers page, plus "View careers page" |
| `/about` | What the site is, how it works, how a company can ask to be removed, and the bot page |
| `/api/revalidate` | POST with a secret token, called by the scraper after each run |
| `/feed.xml` | RSS of new jobs, so people get alerts without accounts |

**Layout:** a filter sidebar on desktop that becomes a sheet on mobile, and the job list on the right.

**Filters:** group toggles (Engineering and Design on by default; Product & Delivery, IT Operations and Business off), category, seniority, work mode and city. They live in URL query params (`?cat=frontend&mode=remote`), so any filtered view is shareable. No text search in v1.

**Job row:** the title as published, company, category badge, city and work mode, our one-line summary, and "first seen 3 days ago", plus an "old posting" badge when stale. Clicking opens the company's own ad. There's no job detail page on our side.

**Language:** nothing is translated. Job titles, cities and links stay exactly as published, in Slovenian or English. The UI and filter labels are in English, and our one-line summary is written in English. The category filters work across both languages, because the LLM classifies Slovenian and English ads into the same categories.

## Compliance and good citizenship

The design keeps legal risk low by construction. This isn't legal advice: get a lawyer's view if the project grows or ever makes money.

- **Sources:** companies' own careers pages only, never job boards or other aggregators.
- **Content:** title, location, work mode, our own summary and a link. No copied descriptions, no logos.
- **Personal data:** none taken from ads. With cookie-less analytics (Plausible or Umami) and no accounts, no cookie banner is needed.
- **Bot behaviour:** robots.txt respected, one request per page per day, an honest User-Agent pointing to `/bot`.
- **Opt-out:** a contact email on `/about`. Removal means setting `enabled: false` and hiding that company's jobs, done within 48 hours.
- **Accuracy note:** each page says listings are copied automatically, can be out of date, and that the company's ad is authoritative.

## Monitoring and failure handling

The main risk is silent breakage: a site redesign makes a company show 0 jobs and nobody notices. Every run records a `ScrapeRun` row, and the workflow posts a short summary at the end.

- **Run summary:** the GitHub Actions job summary lists companies checked, unchanged, updated, failed and empty, plus new and closed job counts.
- **Alert:** if any company has failed 3 days in a row, or more than 10% of companies failed in one run, the workflow fails. GitHub then emails you automatically.
- **Health on `/companies`:** each company shows "last checked OK". A stale one is greyed out, so visitors know its list might be out of date.
- **Minutes budget:** check Actions usage once a month to make sure runs stay well under the 2,000 free minutes.
- **Spot-check:** once a week, compare 5 random companies against their real careers pages. It's the cheapest way to catch LLM classification mistakes.

## Roadmap

See `docs/build-plan.md` for the step-by-step version.

1. **Phase 1: scraper (1–2 weekends).** CLI script, `companies.yaml` with the first 20 URLs, Playwright render, change check, LLM extraction, Neon plus Prisma, lifecycle rules. Done when 3 runs in a row give correct new and closed jobs, and a hand check of the 20 pages finds no misclassified groups.
2. **Phase 2: site (1 weekend).** shadcn/ui list, filters and company pages, deployed to Netlify and revalidated by the webhook. Done when it's public with 20 companies.
3. **Phase 3: all 100 companies (evenings).** Add the remaining URLs in batches of 20, and fix pages that need scrolling, "Load more" or detail-page follow-ups. Done when 100 companies run with under 5% failures.
4. **Phase 4: extras.** RSS, then an email digest with saved filters (double opt-in), a Slovenian UI, and a "suggest a company" form.

## Open questions

- [ ] **LLM provider:** which one Stefan already has an API key for.
- [ ] **Email alerts:** in v1, or RSS first.
