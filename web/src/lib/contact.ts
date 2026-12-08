/**
 * The contact form (/contact): its topics, the fields each topic shows, and small pure helpers.
 * Submissions go to Netlify Forms; the static copy of the form lives in public/__forms.html and must list
 * every field name used here.
 */

export const FORM_NAME = "contact";

export const TOPICS = [
  { value: "remove", label: "Remove my company" },
  { value: "suggest", label: "Suggest a company" },
  { value: "problem", label: "Report a problem" },
  { value: "feedback", label: "Feedback or feature idea" },
  { value: "other", label: "Something else" },
] as const;

export type Topic = (typeof TOPICS)[number]["value"];

export const PROBLEM_TYPES = [
  { value: "outdated", label: "Outdated listings" },
  { value: "closed", label: "Company closed" },
  { value: "wrong_details", label: "Wrong job details" },
  { value: "other", label: "Other" },
] as const;

export type FieldName =
  | "company"
  | "name"
  | "role"
  | "work_email"
  | "linkedin"
  | "careers_url"
  | "problem_type"
  | "link"
  | "message"
  | "email";

export type FieldKind = "text" | "email" | "url" | "textarea" | "problem_type";

export type Field = {
  name: FieldName;
  label: string;
  kind: FieldKind;
  required: boolean;
  /** Suggest tracked company names while typing. */
  companyList?: boolean;
  autoComplete?: string;
  placeholder?: string;
};

const replyEmail: Field = { name: "email", label: "Your email", kind: "email", required: false, autoComplete: "email" };

/** The fields each topic shows, in order. Fields that mean the same thing share a name across topics. */
export const TOPIC_FIELDS: Record<Topic, readonly Field[]> = {
  remove: [
    { name: "company", label: "Company", kind: "text", required: true, companyList: true, autoComplete: "organization" },
    { name: "name", label: "Your name", kind: "text", required: true, autoComplete: "name" },
    { name: "role", label: "Your role", kind: "text", required: true, autoComplete: "organization-title" },
    { name: "work_email", label: "Work email", kind: "email", required: true, autoComplete: "work email" },
    {
      name: "linkedin",
      label: "LinkedIn profile",
      kind: "url",
      required: false,
      placeholder: "https://www.linkedin.com/in/…",
    },
    { name: "message", label: "Message", kind: "textarea", required: false },
  ],
  suggest: [
    { name: "company", label: "Company name", kind: "text", required: true },
    { name: "careers_url", label: "Careers page URL", kind: "url", required: true, placeholder: "https://…" },
    replyEmail,
    { name: "message", label: "Note", kind: "textarea", required: false },
  ],
  problem: [
    { name: "company", label: "Company", kind: "text", required: true, companyList: true },
    { name: "problem_type", label: "Problem", kind: "problem_type", required: true },
    { name: "link", label: "Link to the job or page", kind: "url", required: false, placeholder: "https://…" },
    { name: "message", label: "Details", kind: "textarea", required: true },
    replyEmail,
  ],
  feedback: [{ name: "message", label: "Message", kind: "textarea", required: true }, replyEmail],
  other: [{ name: "message", label: "Message", kind: "textarea", required: true }, replyEmail],
};

export function isTopic(value: unknown): value is Topic {
  return TOPICS.some((t) => t.value === value);
}

export function topicLabel(topic: Topic): string {
  return TOPICS.find((t) => t.value === topic)!.label;
}

/** Free and consumer mail providers: an address there can't show that someone works at a company. */
const FREE_MAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "yahoo.com",
  "ymail.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "gmx.com",
  "gmx.net",
  "gmx.de",
  "yandex.com",
  "yandex.ru",
  "mail.ru",
  "mail.com",
  "zoho.com",
  "tutanota.com",
  "web.de",
  // Slovenian ISPs
  "siol.net",
  "t-2.net",
  "amis.net",
  "telemach.net",
  "email.si",
]);

/** Prefixes like hotmail.co.uk, yahoo.de, outlook.si: the provider name matters, not the country ending. */
const FREE_MAIL_PREFIXES = ["gmail.", "hotmail.", "outlook.", "live.", "yahoo.", "gmx.", "yandex."];

/** True when the address is at a free mail provider (Gmail, Outlook, …), not a company domain. */
export function isFreeMailDomain(email: string): boolean {
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  const domain = email.slice(at + 1).trim().toLowerCase();
  if (!domain) return false;
  return FREE_MAIL_DOMAINS.has(domain) || FREE_MAIL_PREFIXES.some((p) => domain.startsWith(p));
}

/** Adds https:// to a URL typed without a scheme ("acme.si/careers"), so the browser's URL check accepts it. */
export function normalizeUrl(value: string): string {
  const v = value.trim();
  if (!v || /^[a-z][a-z0-9+.-]*:/i.test(v)) return v;
  return `https://${v.replace(/^\/+/, "")}`;
}

/** The notification email's subject, e.g. "yoink · Remove my company · Acme". */
export function contactSubject(topic: Topic, company?: string): string {
  const parts = ["yoink", topicLabel(topic)];
  const c = company?.trim();
  if (c && TOPIC_FIELDS[topic].some((f) => f.name === "company")) parts.push(c);
  return parts.join(" · ");
}

/** The urlencoded body Netlify Forms expects: the form name, the subject, and only this topic's fields. */
export function contactBody(topic: Topic, values: Partial<Record<FieldName, string>>, botField: string): string {
  const body = new URLSearchParams({ "form-name": FORM_NAME, "bot-field": botField, topic });
  for (const f of TOPIC_FIELDS[topic]) body.set(f.name, (values[f.name] ?? "").trim());
  body.set("subject", contactSubject(topic, values.company));
  return body.toString();
}
