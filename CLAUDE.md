# yoink

A free public site listing every open job in Slovenia at about 100 IT companies hiring here, Slovenian or not, read daily from their own careers pages.

Scraping has two stages: a daily **list stage** that only finds jobs on each careers page (`title`, `url`, `listedLocation`), and a once-per-job **detail stage** that opens each new job's own ad and classifies it (category, seniority, work mode, location, summary). Never classify from the list page.

**Read `docs/design.md` before any task.** It's the source of truth for the taxonomy, data model, pipeline and job lifecycle. `docs/build-plan.md` says which phase we're in. Only build what the current phase asks for.

## Stack
- TypeScript everywhere, Node 20+, pnpm workspaces
- `/scraper`: Playwright (Chromium), LLM (`claude-haiku-5-5`, set via `LLM_MODEL`) via the Vercel AI SDK (`ai` + provider package, `generateText` with `output: Output.object({ schema })` and Zod schemas; `generateObject` is deprecated in v7), Prisma
- `/web`: Next.js App Router, shadcn/ui + Tailwind, Prisma (Phase 2)
- Database: Neon Postgres. One Prisma schema, shared by both apps.
- Scheduling: GitHub Actions (private repo, 2,000 free minutes a month, so keep runs short)
- Hosting: Netlify (`yoink-jobs.netlify.app`)

## Rules
- Careers pages only. No ATS APIs, job boards or aggregators. Every company uses the same generic pipeline, with no per-site code unless a page truly can't work otherwise, and then only as a small config option in `companies.yaml`.
- Never store personal data from ads (names, emails, phones). Never store raw HTML, only hashes. Never copy job descriptions; ad text is used only to classify, and `summary` is our own one-liner in English.
- Don't translate job titles. Store them exactly as published.
- Jobs are never deleted. Status changes only through the lifecycle rules in design.md.
- Be a polite bot: one list-page load per company per day, one detail fetch per job ever, one request at a time per host, respect robots.txt, use the `JobBot/1.0` User-Agent.
- Secrets only in `.env` (gitignored), GitHub Actions secrets or Netlify env vars. Never commit them.
- Keep the lifecycle and classification logic in pure functions, and unit-test them (Vitest).
- Every UI change in `/web` must follow `docs/ui-guidelines.md`; read it before touching the UI.
- Small commits with clear messages. Don't refactor beyond the task.
- When unsure about a product decision, ask instead of guessing.

## Layout
```
docs/          design.md, build-plan.md
prisma/        schema.prisma + migrations, shared by scraper and web
scraper/       companies.yaml, prisma.config.ts, src/ (src/generated/ = Prisma client, gitignored)
  fixtures/    scratch output of scrape runs (list/<slug>.txt, detail/<slug>/<id>.txt), gitignored
web/           Next.js app (Phase 2)
```
