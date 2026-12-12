/**
 * Turns a verified Netlify Forms submission of the contact form into a Discord webhook message
 * (netlify/functions/submission-created.mts), and builds the one-line monitoring alerts
 * (netlify/functions/trigger-scrape.mts, scrape-heartbeat.mts). Pure apart from postDiscord, so it's unit-tested.
 */
import { PROBLEM_TYPES, TOPIC_FIELDS, isTopic, topicLabel, type FieldName } from "./contact";

/** Discord's embed limits: https://discord.com/developers/docs/resources/message#embed-object-embed-limits */
export const DISCORD_LIMITS = {
  title: 256,
  description: 4096,
  fields: 25,
  fieldName: 256,
  fieldValue: 1024,
  footer: 2048,
  /** All titles, descriptions, field names and values, and footers in one message together. */
  total: 6000,
} as const;

export type DiscordEmbed = {
  title: string;
  description?: string;
  color: number;
  fields: { name: string; value: string; inline?: boolean }[];
  footer?: { text: string };
  timestamp?: string;
};

export type DiscordMessage = {
  username: string;
  embeds: DiscordEmbed[];
  /** Never ping anyone, whatever a visitor typed (@everyone, role or user mentions). */
  allowed_mentions: { parse: [] };
};

const TOPIC_COLORS: Record<string, number> = {
  remove: 0xdc2626, // red: needs action within 48 hours
  suggest: 0x2563eb,
  problem: 0xd97706,
  feedback: 0x16a34a,
  other: 0x71717a,
};

/** Cuts text to `max` characters, ending in "…" when it was longer. */
export function truncate(text: string, max: number): string {
  const chars = Array.from(text); // don't split a surrogate pair (emoji)
  return chars.length <= max ? text : chars.slice(0, max - 1).join("") + "…";
}

function displayValue(name: FieldName, value: string): string {
  if (name === "problem_type") return PROBLEM_TYPES.find((p) => p.value === value)?.label ?? value;
  return value;
}

/**
 * The webhook message for one submission: the subject as the title, the topic, then every filled field the form
 * defines, in form order. The message goes in the description (more room than a field). Anything else Netlify adds
 * to `data` (IP, user agent, referrer, the honeypot) is left out.
 */
export function discordMessage(
  data: Record<string, unknown>,
  meta: { formName?: string; createdAt?: string } = {},
): DiscordMessage {
  const str = (key: string) => (typeof data[key] === "string" ? (data[key] as string).trim() : "");
  const topic = str("topic");
  const known = isTopic(topic);

  const title = truncate(str("subject") || `yoink · ${known ? topicLabel(topic) : "Contact"}`, DISCORD_LIMITS.title);
  const fields: DiscordEmbed["fields"] = [
    { name: "Topic", value: truncate(known ? topicLabel(topic) : topic || "(none)", DISCORD_LIMITS.fieldValue), inline: true },
  ];

  // Every field any topic defines, so a value is never dropped, labelled as the chosen topic labels it.
  const labels = new Map<FieldName, string>();
  for (const f of known ? TOPIC_FIELDS[topic] : []) labels.set(f.name, f.label);
  for (const fs of Object.values(TOPIC_FIELDS)) for (const f of fs) if (!labels.has(f.name)) labels.set(f.name, f.label);

  let description: string | undefined;
  for (const [name, label] of labels) {
    const value = str(name);
    if (!value) continue;
    if (name === "message") {
      description = truncate(value, DISCORD_LIMITS.description);
      continue;
    }
    fields.push({
      name: truncate(label, DISCORD_LIMITS.fieldName),
      value: truncate(displayValue(name, value), DISCORD_LIMITS.fieldValue),
      inline: value.length <= 40,
    });
  }

  const embed: DiscordEmbed = {
    title,
    color: TOPIC_COLORS[topic] ?? TOPIC_COLORS.other,
    fields: fields.slice(0, DISCORD_LIMITS.fields),
    footer: { text: truncate(`Netlify Forms · ${meta.formName ?? "contact"}`, DISCORD_LIMITS.footer) },
  };
  if (meta.createdAt && !Number.isNaN(Date.parse(meta.createdAt))) embed.timestamp = new Date(meta.createdAt).toISOString();

  if (description) embed.description = description;
  fitTotal(embed);

  return { username: "yoink contact", embeds: [embed], allowed_mentions: { parse: [] } };
}

/** The characters Discord counts toward the 6000 total. */
export function embedLength(e: DiscordEmbed): number {
  const len = (s?: string) => (s ? Array.from(s).length : 0);
  return len(e.title) + len(e.description) + len(e.footer?.text) + e.fields.reduce((n, f) => n + len(f.name) + len(f.value), 0);
}

/** Shortens the embed to Discord's 6000-character total: the description first, then fields from the last one up. */
function fitTotal(e: DiscordEmbed): void {
  let excess = embedLength(e) - DISCORD_LIMITS.total;
  if (excess <= 0) return;
  if (e.description) {
    const keep = Array.from(e.description).length - excess;
    if (keep >= 2) {
      e.description = truncate(e.description, keep);
      return;
    }
    delete e.description;
    excess = embedLength(e) - DISCORD_LIMITS.total;
  }
  // Field 0 is the topic; it always stays.
  for (let i = e.fields.length - 1; i > 0 && excess > 0; i--) {
    const f = e.fields[i];
    const keep = Array.from(f.value).length - excess;
    if (keep >= 2) {
      f.value = truncate(f.value, keep);
      return;
    }
    e.fields.splice(i, 1);
    excess = embedLength(e) - DISCORD_LIMITS.total;
  }
}

/** A plain-text webhook message, for monitoring alerts. */
export type DiscordAlert = {
  username: string;
  content: string;
  /** Never ping anyone. */
  allowed_mentions: { parse: [] };
};

/** Discord's limit on a message's `content`. */
const CONTENT_MAX = 2000;

/** A one-line monitoring alert, with mentions disabled. */
export function discordAlert(text: string): DiscordAlert {
  return { username: "yoink monitor", content: truncate(text, CONTENT_MAX), allowed_mentions: { parse: [] } };
}

/** Hours without a scrape before the heartbeat alerts: the daily run plus some slack. */
export const STALE_SCRAPE_HOURS = 26;

/**
 * The heartbeat's alert text when the newest scrape run started `maxHours` or more before `now`, or when there is
 * no run at all; null when it's recent enough.
 */
export function staleScrapeAlert(last: Date | null, now: Date, maxHours = STALE_SCRAPE_HOURS): string | null {
  if (!last) return "⚠️ yoink: no scrape run recorded yet (last run: none)";
  const hours = Math.floor((now.getTime() - last.getTime()) / 3_600_000);
  if (hours < maxHours) return null;
  const when = last.toISOString().slice(0, 16).replace("T", " ");
  return `⚠️ yoink: no scrape in ${hours} hours (last run: ${when} UTC)`;
}

/** Posts a webhook message; throws on a network error, a timeout or any answer other than 2xx. */
export async function postDiscord(url: string, message: DiscordMessage | DiscordAlert, timeoutMs = 8000): Promise<void> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Discord answered ${res.status}: ${(await res.text()).slice(0, 500)}`);
}
