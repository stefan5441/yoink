/**
 * Netlify event-triggered function: runs once for each verified (non-spam) Netlify Forms submission, after it's
 * stored, and posts it to Discord. The name `submission-created` is what makes Netlify call it.
 *
 * Env var (Netlify UI, Functions scope): DISCORD_WEBHOOK_URL. Missing, or Discord failing, is only logged: the
 * submission is already saved and still emailed, so this always returns 200.
 */
import { discordMessage } from "../../src/lib/discord";

type SubmissionEvent = { body: string | null };
type Submission = { form_name?: string; created_at?: string; data?: Record<string, unknown> };

const ok = { statusCode: 200, body: "" };

export const handler = async (event: SubmissionEvent) => {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) {
    console.warn("submission-created: DISCORD_WEBHOOK_URL is not set, skipping Discord");
    return ok;
  }

  try {
    const payload = (JSON.parse(event.body ?? "{}") as { payload?: Submission }).payload;
    if (!payload?.data) {
      console.warn("submission-created: no submission data in the event, skipping Discord");
      return ok;
    }
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(discordMessage(payload.data, { formName: payload.form_name, createdAt: payload.created_at })),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error(`submission-created: Discord answered ${res.status}: ${(await res.text()).slice(0, 500)}`);
  } catch (err) {
    console.error("submission-created: couldn't post to Discord:", err);
  }
  return ok;
};
