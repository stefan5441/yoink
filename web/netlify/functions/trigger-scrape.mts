/**
 * Netlify scheduled function: starts the daily scrape at 04:00 UTC by dispatching the GitHub Actions workflow
 * `.github/workflows/scrape.yml` (workflow_dispatch). It replaces GitHub's own cron, which can start hours late and
 * turns itself off after 60 days without repo activity.
 *
 * Env vars (Netlify UI, Functions scope): GITHUB_DISPATCH_TOKEN, a fine-grained GitHub token for this repo with
 * Actions read and write; DISCORD_WEBHOOK_URL (optional). A missing token, a failed request or any answer other
 * than 204 posts a one-line alert to Discord, then is logged and thrown, so the run shows as failed in the Netlify
 * function logs. The token is never logged or sent to Discord, and neither is GitHub's answer body.
 */
import { discordAlert, postDiscord } from "../../src/lib/discord";

const DISPATCH_URL = "https://api.github.com/repos/stefan5441/yoink/actions/workflows/scrape.yml/dispatches";

/** Best effort: a missing webhook or a Discord error is only logged, so the dispatch error is what gets thrown. */
const notifyDiscord = async (reason: string) => {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) {
    console.warn("trigger-scrape: DISCORD_WEBHOOK_URL is not set, skipping the Discord alert");
    return;
  }
  try {
    await postDiscord(url, discordAlert(`⚠️ yoink: couldn't start the daily scrape (${reason})`));
  } catch (err) {
    console.error("trigger-scrape: couldn't post the alert to Discord:", err);
  }
};

const triggerScrape = async () => {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) {
    console.error("trigger-scrape: GITHUB_DISPATCH_TOKEN is not set");
    await notifyDiscord("GITHUB_DISPATCH_TOKEN is not set");
    throw new Error("trigger-scrape: GITHUB_DISPATCH_TOKEN is not set");
  }

  let res: Response;
  try {
    res = await fetch(DISPATCH_URL, {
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
  } catch (err) {
    console.error("trigger-scrape: the dispatch request failed:", err);
    await notifyDiscord("dispatch request failed");
    throw err;
  }

  if (res.status !== 204) {
    const body = (await res.text()).slice(0, 500);
    console.error(`trigger-scrape: GitHub answered ${res.status}: ${body}`);
    await notifyDiscord(`GitHub status ${res.status}`);
    throw new Error(`trigger-scrape: GitHub answered ${res.status}`);
  }
  console.log("trigger-scrape: dispatched the daily scrape workflow");
};

export default triggerScrape;

export const config = { schedule: "0 4 * * *" }; // UTC
