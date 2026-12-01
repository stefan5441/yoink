// List stage step 4 (design.md): the change check. The hash covers the
// combined text and links of all list pages, normalized so that relative
// dates ("posted 3 days ago", "pred 3 dnevi") and clock times ("Last update:
// 21:10:34") don't count as a change.

import { createHash } from "node:crypto";
import type { Link } from "./list-fixture.js";

const B = "(?<![\\p{L}\\p{N}])"; // word start
const E = "(?![\\p{L}\\p{N}])"; // word end
const re = (s: string) => new RegExp(s, "giu");

const RELATIVE_DATES = [
  // "posted 3 days ago", "30+ days ago", "an hour ago", "updated a month ago"
  re(`${B}(?:(?:posted|updated|published|added)\\s+)?(?:\\d+\\+?|an?|one|few|a few)\\s+(?:second|minute|hour|day|week|month|year)s?\\s+ago${E}`),
  // "posted today", "yesterday", "just now"
  re(`${B}(?:(?:posted|updated|published|added)\\s+)?(?:today|yesterday|just now)${E}`),
  // "pred 3 dnevi", "pred enim tednom", "pred 2 mesecema", "pred 5 urami"
  re(`${B}(?:objavljeno\\s+)?pred\\s+(?:\\d+\\+?|enim|eno|dvema|tremi|štirimi|nekaj)\\s+(?:sekund|minut|ur|dn|dnev|ted|mesec|let)\\p{L}*`),
  // "danes", "včeraj"
  re(`${B}(?:objavljeno\\s+)?(?:danes|včeraj)${E}`),
  // clock times, e.g. "Last update: 21:10:34" (changes on every load)
  re(`${B}\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s?[ap]\\.?m\\.?)?${E}`),
];

/** Strips relative dates and collapses whitespace. */
export function normalizeForHash(s: string): string {
  let out = s.normalize("NFC");
  for (const r of RELATIVE_DATES) out = out.replace(r, " ");
  return out.replace(/\s+/g, " ").trim();
}

export function pageHash(text: string, links: readonly Link[]): string {
  const parts = [normalizeForHash(text), ...links.map((l) => `${normalizeForHash(l.text)} | ${l.url.trim()}`)];
  return createHash("sha256").update(parts.join("\n")).digest("hex");
}
