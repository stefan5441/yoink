# yoink

A free public site listing IT and design jobs in Slovenia, read daily from the careers pages of about 100 Slovenian IT companies.

**Read `docs/design.md` before any task.** It's the source of truth for the taxonomy, data model, pipeline and job lifecycle. `docs/build-plan.md` says which phase we're in. Only build what the current phase asks for.

## Stack
- TypeScript everywhere, Node 20+, pnpm workspaces
- `/scraper`: Playwright (Chromium), LLM extraction via the Vercel AI SDK (`ai` + provider package, `generateText` with `output: Output.object({ schema })` and Zod schemas; `generateObject` is deprecated in v7), Prisma
- `/web`: Next.js App Router, shadcn/ui + Tailwind, Prisma (Phase 2)
- Database: Neon Postgres. One Prisma schema, shared by both apps.
- Scheduling: GitHub Actions (private repo, 2,000 free minutes a month, so keep runs short)
- Hosting: Netlify (`yoink.netlify.app`)

## Rules
- Careers pages only. No ATS APIs, job boards or aggregators. Every company uses the same generic pipeline, with no per-site code unless a page truly can't work otherwise, and then only as a small config option in `companies.yaml`.
- Never store personal data from ads (names, emails, phones). Never store raw HTML, only hashes. Never copy job descriptions; `summary` is our own one-liner in English.
- Don't translate job titles. Store them exactly as published.
- Jobs are never deleted. Status changes only through the lifecycle rules in design.md.
- Be a polite bot: one request per page per day, respect robots.txt, use the `JobBot/1.0` User-Agent.
- Secrets only in `.env` (gitignored), GitHub Actions secrets or Netlify env vars. Never commit them.
- Keep the lifecycle and classification logic in pure functions, and unit-test them (Vitest).
- Small commits with clear messages. Don't refactor beyond the task.
- When unsure about a product decision, ask instead of guessing.

## Layout
```
docs/          design.md, build-plan.md
scraper/       companies.yaml, fixtures/, src/
web/           Next.js app (Phase 2)
```
