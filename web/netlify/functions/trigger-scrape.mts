/**
 * Netlify scheduled function: starts the daily scrape at 04:00 UTC by dispatching the GitHub Actions workflow
 * `.github/workflows/scrape.yml` (workflow_dispatch). It replaces GitHub's own cron, which can start hours late and
 * turns itself off after 60 days without repo activity.
 *
 * Env var (Netlify UI, Functions scope): GITHUB_DISPATCH_TOKEN, a fine-grained GitHub token for this repo with
 * Actions read and write. A missing token or any answer other than 204 is logged and thrown, so the run shows as
 * failed in the Netlify function logs. The token itself is never logged.
 */

const DISPATCH_URL = "https://api.github.com/repos/stefan5441/yoink/actions/workflows/scrape.yml/dispatches";

const triggerScrape = async () => {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) {
    console.error("trigger-scrape: GITHUB_DISPATCH_TOKEN is not set");
    throw new Error("trigger-scrape: GITHUB_DISPATCH_TOKEN is not set");
  }

  const res = await fetch(DISPATCH_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "yoink",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: "main" }),
    signal: AbortSignal.timeout(10000),
  });

  if (res.status !== 204) {
    const body = (await res.text()).slice(0, 500);
    console.error(`trigger-scrape: GitHub answered ${res.status}: ${body}`);
    throw new Error(`trigger-scrape: GitHub answered ${res.status}`);
  }
  console.log("trigger-scrape: dispatched the daily scrape workflow");
};

export default triggerScrape;

export const config = { schedule: "0 4 * * *" }; // UTC
