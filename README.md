# yoink

Every open job in Slovenia at IT companies hiring here, Slovenian or not, in one list. It's read daily from each company's own careers page.

**Live site: [yoink-jobs.netlify.app](https://yoink-jobs.netlify.app)**

yoink tracks around 60 companies. Every job links straight back to the company's own ad. There are no job boards or aggregators in between, and the site doesn't rewrite the ads.

## How it works

```
GitHub Actions (daily)
  │
  ├─ list stage    Playwright opens each careers page once and finds the jobs on it
  │                (title, link, listed location)
  │
  ├─ detail stage  each new job's own ad is opened once and classified by an LLM:
  │                category, seniority, work mode, location, plus a one-line summary
  │
  ├─ Neon Postgres jobs and their lifecycle (open → stale → closed), via Prisma
  │
  └─ Netlify       a Next.js site reads the database and refreshes after each run
```

- **List stage:** runs every day for every company. It only finds jobs and never classifies them.
- **Detail stage:** runs once per job, ever. The ad text is used to classify the job and is then thrown away. yoink stores only its own English one-line summary, never the ad, the raw HTML or any personal data such as names, emails or phone numbers.
- **Polite bot:** yoink respects robots.txt, makes one request at a time per host, loads each careers page at most once a day and sends the `JobBot/1.0` user agent.
- **No per-site code:** every company goes through the same generic pipeline. A page that can't work any other way gets a small option in [scraper/companies.yaml](scraper/companies.yaml).

The full design (taxonomy, data model, job lifecycle) is in [docs/design.md](docs/design.md).

## Run it locally

You need Node 20+, [pnpm](https://pnpm.io) and a Postgres database (a free [Neon](https://neon.tech) project works).

```sh
pnpm install
cp .env.example .env    # then fill it in, see below
```

| Variable | Needed for | What it is |
| --- | --- | --- |
| `DATABASE_URL` | scraper, site | Postgres connection string (Neon's pooled one) |
| `ANTHROPIC_API_KEY` | scraper | API key for the classifier |
| `LLM_MODEL` | scraper | Model id, e.g. `claude-haiku-5-5` |
| `REVALIDATE_TOKEN` | scraper, site | Any random string. The scraper uses it to tell the site to refresh |
| `SITE_URL` | scraper | Site to refresh after a run, e.g. `http://localhost:3000` |
| `DISCORD_WEBHOOK_URL` | site, optional | Receives contact form submissions (Netlify Functions only) |
| `GITHUB_DISPATCH_TOKEN` | site (Netlify Functions only) | GitHub token (Actions read and write) that starts the daily scrape |

Set up the database and a browser:

```sh
pnpm --filter @yoink/scraper db:deploy                        # apply migrations
pnpm --filter @yoink/scraper exec playwright install chromium
```

Scrape:

```sh
pnpm --filter @yoink/scraper scrape                           # full daily run: list + detail
pnpm --filter @yoink/scraper scrape:list <slug...>            # list stage only, prints JSON
pnpm --filter @yoink/scraper scrape:detail <slug> --limit 3   # detail stage for one company
```

Run the site:

```sh
pnpm dev                # http://localhost:3000
```

Tests and type checks:

```sh
pnpm -r test
pnpm -r typecheck
```

## Suggest a company

Two ways:

- Use the [contact form](https://yoink-jobs.netlify.app/contact).
- Open a pull request that adds the company to [scraper/companies.yaml](scraper/companies.yaml).

yoink lists IT companies that hire in Slovenia, Slovenian or not, and have their own careers page. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Status

yoink is a side project, built and run in spare time. Data can be up to a day old, a careers page redesign can break a company until someone fixes it, and the classification is done by an LLM, so it's sometimes wrong. Always check the company's own ad.

## License

[MIT](LICENSE)
