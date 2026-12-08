# Contributing

Thanks for helping. A few rules:

- **Keep PRs small.** One change per PR, with a clear title and commit messages. Open an issue first for anything larger.
- **Run the checks** before you push:
  ```sh
  pnpm -r test
  pnpm -r typecheck
  pnpm --filter @yoink/web lint   # if you touched the site
  ```
- **Read [docs/design.md](docs/design.md) first.** It's the source of truth for the taxonomy, data model and job lifecycle. UI changes must follow [docs/ui-guidelines.md](docs/ui-guidelines.md).

## Adding a company

Add an entry to [scraper/companies.yaml](scraper/companies.yaml):

```yaml
- slug: example-company
  name: Example Company
  careersUrl: https://example.com/careers
  enabled: true
```

The company must:

- be an IT company that hires in Slovenia (it doesn't have to be Slovenian), and
- have its own careers page that lists open jobs. Job boards, aggregators and ATS APIs aren't accepted.

All companies use the same generic scraper, so please don't add per-site code. If a page really can't work otherwise, use one of the small options documented at the top of `companies.yaml`.

You can try the company locally with `pnpm --filter @yoink/scraper scrape:list <slug>`.
