# Build plan

How to build yoink with Claude Code: in phases, checking each against real careers pages. **Don't one-shot it.** The hard part is getting the right jobs and the right labels out of messy real pages, not the code.

Working rules for every phase:

- Start in **plan mode** and read the plan before letting it write code.
- Review the diffs.
- Commit after each working step, so a bad turn costs one revert instead of a rewrite.
- Understand the pipeline and lifecycle code yourself. If a scrape breaks at 5am, you're the one who fixes it.

## Phase 0 — Setup ✅

- [x] Public repo (MIT), monorepo with `/scraper` and `/web`
- [x] `docs/design.md`, `docs/build-plan.md`, `CLAUDE.md`
- [x] LLM: `claude-haiku-5-5` via the Vercel AI SDK
- [x] Neon project, `DATABASE_URL` in `.env` (needed from Phase 1c)
- [x] First 20 careers URLs in `scraper/companies.yaml`

## Phase 1 restart — wipe the old scraper ✅

The first prototype classified jobs from list pages, which don't contain the information. Start over:

- Keep: `companies.yaml`, `src/taxonomy.ts` + its tests (categories, group derivation, `resolveLocation`), the pnpm and TypeScript setup.
- Delete: everything else in `scraper/src` and `scraper/fixtures`.

## Phase 1a — List stage ✅

- `pnpm scrape:list <slug...>`: render the careers page (cookie banners, load more, pagination, iframes), save `fixtures/list/<slug>.txt`, LLM → `{ title, url, listedLocation }[]`, print JSON.
- Flags: `--fetch-only` and `--from-fixture`, like before.
- Stefan checks results manually against the live pages: for 5–10 companies, the saved fixture and the printed jobs next to the live page.
- **Done when** on those companies every real job is found, nothing that isn't a job is listed, and every URL opens the right job.

## Phase 1b — Detail stage ✅

- `pnpm scrape:detail <slug> [--limit N]`: for each job from the list stage, get the ad text (page, same-page section, or PDF), save `fixtures/detail/<slug>/<id>.txt`, LLM → category, seniority, workMode, location, summary. Print JSON.
- Polite fetching: one request at a time per host, 1–2 s pause.
- Stefan checks results manually against the live pages: ~20 ads across different companies and categories.
- **Done when** category is right on ~90%+ and seniority/work mode mistakes are only cases where the ad is genuinely unclear.

## Phase 1c — Database and lifecycle ✅

- Prisma schema from `docs/design.md` (with `detailStatus`), upsert, fingerprint, lifecycle.
- Fingerprint, URL-change fallback, lifecycle and `resolveLocation` are **pure functions with unit tests**:
  - missing for 2 successful runs → closed; a failed run isn't a miss
  - reappears within 30 days → same row reopens, no new detail fetch
  - reappears after 30 days → new row
  - first seen more than 6 months ago and still listed → stale
  - one job missing + one new with the same title and city → URL change, same row
  - detail fails 3 times → FAILED, classified from title
- `pnpm scrape` = list stage for all companies, then detail stage for pending jobs, writing to Neon.
- **Done when** tests pass and 3 runs on 20 companies give correct new and closed jobs.

## Phase 1d — Daily run ✅

- Backfill once locally: `pnpm scrape` on all 20 companies.
- GitHub Actions workflow (manual trigger only), secrets, job summary, failure alerts.
- Started daily at 04:00 UTC by the Netlify scheduled function `web/netlify/functions/trigger-scrape.mts` via `workflow_dispatch` (needs `GITHUB_DISPATCH_TOKEN` on Netlify).
- Run it manually a few times before relying on the daily trigger.

## Phase 2 — Site (fresh Claude Code session)

- [x] Next.js App Router, shadcn/ui and Tailwind, reading the data already in Neon (`pnpm dev`, built and checked locally)
- [x] `/`, `/companies`, `/companies/[slug]`, `/about`, `/api/revalidate`; `/bot` redirects to `/about#bot`
- [x] Home page at `/`; the jobs list moves to `/jobs` (old `/?filters` links redirect there)
- [x] Contact form at `/contact` (Netlify Forms), no email address on the site. Enable form detection and an email notification in Netlify after deploy
- [x] Scraper calls the revalidate webhook after each run (`SITE_URL` + `REVALIDATE_TOKEN`; a failure only warns)
- [x] Deploy to Netlify at `yoink-jobs.netlify.app`. Test the revalidate webhook **early**.

## Phase 3 — Companies

- ~60 companies added.
- More are added from suggestions via the contact form: add to `companies.yaml` → `pnpm scrape:list <slug>` to check → push → `pnpm scrape`.

## Phase 4 — Next

- Slovenian UI.
- Statistics from stored jobs.
- Maybe later: pagination on `/jobs` (infinite scroll, cursor-based), only if the page gets too slow (e.g. mobile Lighthouse performance under 95).
