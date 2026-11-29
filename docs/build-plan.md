# Build plan

How to build yoink with Claude Code: in phases, checking each one against real careers pages. **Don't one-shot it.** The hard part is extraction quality on messy real pages, not the code.

Working rules for every phase:
- Start in **plan mode** and read the plan before letting it write code.
- Review the diffs.
- Commit after each working step, so a bad turn costs one revert instead of a rewrite.
- Understand the pipeline and lifecycle code yourself. If a scrape breaks at 5am, you're the one who fixes it.

## Phase 0 — Setup (done when this file is in the repo)
- [x] Private repo `stefan5441/yoink`, a monorepo with `/scraper` and `/web`
- [x] `docs/design.md` (the technical design)
- [x] `CLAUDE.md` (stack, rules, pointers)
- [ ] Create a Neon project and put `DATABASE_URL` in `.env`
- [ ] Pick the LLM provider and put its key in `.env`
- [ ] Add the first 20 careers URLs to `scraper/companies.yaml`

## Phase 1a — Extraction prototype (the most important step)
- A single script: URL → Playwright render → save text to `scraper/fixtures/<slug>.txt` → LLM → print job JSON.
- No database yet.
- Run it on 5–10 real URLs, the ugliest ones first.
- Iterate on the prompt and schema until the output is right. Fixtures let you re-test without re-scraping.
- **Done when** every fixture produces correct jobs with correct group, category, seniority, work mode and city.

## Phase 1b — Database and lifecycle
- Prisma schema (see design.md), upsert, open/stale/closed rules.
- The lifecycle is a **pure function with unit tests**:
  - missing for 2 successful runs → closed
  - a failed run doesn't count as a miss
  - reappears within 30 days → same row reopens
  - reappears after 30 days → new row
  - first seen more than 6 months ago and still listed → stale
- **Done when** the tests pass and 3 manual runs on 20 companies give correct new and closed jobs.

## Phase 1c — Daily run
- GitHub Actions workflow (daily, 05:00), secrets, job summary, failure alerts.
- Run it manually a few times, then turn on the schedule.

## Phase 2 — Site (fresh Claude Code session)
- Next.js App Router, shadcn/ui and Tailwind, reading the data already in Neon.
- Deploy to Netlify at `yoink.netlify.app`. Test the revalidate webhook **early**.

## Phase 3 — Scale to 100
- Add companies 20 at a time and fix the odd pages as they come.
- **Done when** fewer than 5% of companies fail per run.

## Phase 4 — Extras
- RSS → email digest → Slovenian UI → "suggest a company" form.
