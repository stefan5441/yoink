/**
 * Netlify scheduled function: checks at 10:00 UTC, six hours after trigger-scrape starts the daily run, that a
 * scrape actually happened. If the newest ScrapeRun (any status) started 26 or more hours ago, or there is none, it
 * posts a one-line alert to Discord; otherwise it only logs.
 *
 * Env vars (Netlify UI, Functions scope): DATABASE_URL, DISCORD_WEBHOOK_URL. A database error, a missing webhook
 * URL when an alert is due, or a Discord error is logged and thrown, so the run shows as failed in the Netlify
 * function logs.
 */
import { createDb } from "../../src/lib/db-client";
import { discordAlert, postDiscord, staleScrapeAlert } from "../../src/lib/discord";

const scrapeHeartbeat = async () => {
  let last: Date | null;
  let db: ReturnType<typeof createDb> | undefined;
  try {
    db = createDb();
    const run = await db.scrapeRun.findFirst({ orderBy: { startedAt: "desc" }, select: { startedAt: true } });
    last = run?.startedAt ?? null;
  } catch (err) {
    console.error("scrape-heartbeat: couldn't read the newest scrape run:", err);
    throw err;
  } finally {
    await db?.$disconnect().catch(() => {});
  }

  const alert = staleScrapeAlert(last, new Date());
  if (!alert) {
    console.log(`scrape-heartbeat: last run ${last!.toISOString()}, OK`);
    return;
  }

  console.warn(`scrape-heartbeat: ${alert}`);
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) {
    console.error("scrape-heartbeat: DISCORD_WEBHOOK_URL is not set, can't send the alert");
    throw new Error("scrape-heartbeat: DISCORD_WEBHOOK_URL is not set");
  }
  try {
    await postDiscord(url, discordAlert(alert));
  } catch (err) {
    console.error("scrape-heartbeat: couldn't post the alert to Discord:", err);
    throw err;
  }
  console.log("scrape-heartbeat: alert posted to Discord");
};

export default scrapeHeartbeat;

export const config = { schedule: "0 10 * * *" }; // UTC
