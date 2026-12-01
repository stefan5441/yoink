# Build plan

How to build yoink with Claude Code: in phases, checking each against real careers pages. **Don't one-shot it.** The hard part is getting the right jobs and the right labels out of messy real pages, not the code.

Working rules for every phase:

- Start in **plan mode** and read the plan before letting it write code.
- Review the diffs.
- Commit after each working step, so a bad turn costs one revert instead of a rewrite.
- Understand the pipeline and lifecycle code yourself. If a scrape breaks at 5am, you're the one who fixes it.

## Phase 0 — Setup ✅

- [x] Private repo, monorepo with `/scraper` and `/web`
- [x] `docs/design.md`, `docs/build-plan.md`, `CLAUDE.md`
- [x] LLM: `claude-haiku-5-5` via the Vercel AI SDK
- [ ] Neon project, `DATABASE_URL` in `.env` (needed from Phase 1c)
- [ ] First 20 careers URLs in `scraper/companies.yaml`

## Phase 1 restart — wipe the old scraper

The first prototype classified jobs from list pages, which don't contain the information. Start over:

- Keep: `companies.yaml`, `src/taxonomy.ts` + its tests (categories, group derivation, `resolveLocation`), the pnpm and TypeScript setup.
- Delete: everything else in `scraper/src`, `scraper/eval`, `scraper/fixtures`.

## Phase 1a — List stage

- `pnpm scrape:list <slug...>`: render the careers page (cookie banners, load more, pagination, iframes), save `fixtures/list/<slug>.txt`, LLM → `{ title, url, listedLocation }[]`, print JSON.
- Flags: `--fetch-only` and `--from-fixture`, like before.
- `pnpm eval:list` + `pnpm eval:add list <slug>`.
- **Your job:** for 5–10 companies, open the saved fixture next to the live page. Are all jobs in the text? Then label the expected job lists (title + url + location as written).
- **Done when** recall is 100% and precision ~100% on the eval companies, and every URL opens the right job.

## Phase 1b — Detail stage

- `pnpm scrape:detail <slug> [--limit N]`: for each job from the list stage, get the ad text (page, same-page section, or PDF), save `fixtures/detail/<slug>/<id>.txt`, LLM → category, seniority, workMode, location, summary. Print JSON.
- Polite fetching: one request at a time per host, 1–2 s pause.
- `pnpm eval:detail` + `pnpm eval:add detail <slug> <jobUrl>`.
- **Your job:** label ~20 ads across different companies and categories, with whatever the ad text actually says.
- **Done when** category is right on ~90%+ and seniority/work mode mistakes are only cases where the ad is genuinely unclear.

## Phase 1c — Database and lifecycle

- Prisma schema from design.md (with `detailStatus`), upsert, fingerprint, lifecycle.
- Fingerprint, URL-change fallback, lifecycle and `resolveLocation` are **pure functions with unit tests**:
  - missing for 2 successful runs → closed; a failed run isn't a miss
  - reappears within 30 days → same row reopens, no new detail fetch
  - reappears after 30 days → new row
  - first seen more than 6 months ago and still listed → stale
  - one job missing + one new with the same title and city → URL change, same row
  - detail fails 3 times → FAILED, classified from title
- `pnpm scrape` = list stage for all companies, then detail stage for pending jobs, writing to Neon.
- **Done when** tests pass and 3 runs on 20 companies give correct new and closed jobs.

## Phase 1d — Daily run

- Backfill once locally: `pnpm scrape` on all 20 companies.
- GitHub Actions workflow (daily, 05:00), secrets, job summary, failure alerts.
- Run it manually a few times, then turn on the schedule.

## Phase 2 — Site (fresh Claude Code session)

- Next.js App Router, shadcn/ui and Tailwind, reading the data already in Neon.
- Deploy to Netlify at `yoink.netlify.app`. Test the revalidate webhook **early**.

## Phase 3 — Scale to 100

- Add companies 20 at a time. For each new batch: check list fixtures against live pages, add the tricky ones to the evals.
- **Done when** fewer than 5% of companies fail per run.

## Phase 4 — Extras

- RSS → email digest → Slovenian UI → "suggest a company" form.
