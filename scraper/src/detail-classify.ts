// Detail stage step 10 (design.md): the LLM classifies one job from its full
// ad. It only picks the category; the group and the final location are
// resolved in code (detail-resolve.ts).

import { anthropic } from "@ai-sdk/anthropic";
import { Output, generateText } from "ai";
import { z } from "zod";
import { log } from "./config.js";
import { capText } from "./text-cap.js";
import type { DetailClassification } from "./detail-resolve.js";
import { CATEGORIES, CATEGORY_IDS, GROUPS, SENIORITIES, WORK_MODES } from "./taxonomy.js";

/**
 * Bump when the classifier's prompt, schema or model changes in a way that
 * should re-label existing jobs; `pnpm reclassify` then re-does older rows.
 */
export const CLASSIFIER_VERSION = 3;

const MAX_AD_CHARS = 40_000;

/** Stands in for the ad text when a job's ad couldn't be fetched (detail FAILED). */
export const NO_AD_TEXT =
  "(The ad could not be fetched. Classify from the TITLE and LISTED LOCATION only; use general / unspecified / null for anything they don't make clear.)";

const LocationSchema = z.object({
  cities: z
    .array(z.string())
    .describe('Each city as written, one per entry: "Ljubljana, Maribor" → ["Ljubljana", "Maribor"]. Empty if none is given.'),
  countries: z
    .array(z.string())
    .describe(
      'ISO 3166-1 alpha-2 codes, e.g. ["SI"], ["SI","HR"]. "EU" for EU- or Europe-wide remote. Regions: "APAC", "EMEA", "LATAM", "NORAM" (North America).',
    ),
});

const ClassificationSchema = z.object({
  category: z.enum(CATEGORY_IDS),
  seniority: z.enum(SENIORITIES),
  workMode: z.enum(WORK_MODES),
  location: LocationSchema.nullable().describe("Where this job is based, according to the ad. null if the ad doesn't say."),
  listedLocationParsed: LocationSchema.nullable().describe("LISTED LOCATION turned into cities and countries. null if it is empty."),
  summary: z.string().describe("Our own one-line English summary of the role, at most 15 words."),
});

const GROUP_LABELS: Record<(typeof GROUPS)[number], string> = {
  engineering: "Engineering",
  design: "Design",
  product: "Product & Delivery",
  it_ops: "IT Operations",
  business: "Business",
};

const taxonomyTable = GROUPS.map((g) => {
  const cats = Object.entries(CATEGORIES)
    .filter(([, c]) => c.group === g)
    .map(([id, c]) => `${id} (${c.label})`);
  return `- ${GROUP_LABELS[g]}: ${cats.join(", ")}`;
}).join("\n");

const INSTRUCTIONS = `You classify one job ad from the careers site of a company that hires in Slovenia (it may be based anywhere). The ad may be in Slovenian or English. AD TEXT is the visible text of the job's own page, a section of the careers page, or a PDF; it can include unrelated page text such as other openings, benefits or the company's addresses.

Never guess: when the ad doesn't make something clear, use general (category), unspecified (seniority, work mode) or null (location).

category: exactly one id, by the work the job does:
${taxonomyTable}

Category rules:
- A team or domain named in the title or ad ("Data team", "Platform team", "Security") decides the category.
- Technology hints: React / Angular / Vue → frontend. iOS / Android / Flutter / React Native → mobile. Java / .NET / C# / PHP / Python / Go / Node without frontend work → backend. Drupal / WordPress → backend.
- Hardware, electronics, PCB, schematic or HW layout design and development → embedded, never ux_ui. ux_ui is only for designing the user interface and user experience of software products.
- fullstack only when the ad says full-stack or asks for both frontend and backend work.
- general only for software engineering jobs whose ad doesn't point to any part of the stack. With the full ad this should be rare.
- Engineering Manager, CTO, VP / Head of Engineering → an Engineering category matching their area (general if none), with seniority manager.
- Non-engineering roles go in their own group: sales, marketing, HR, finance, customer success, operations; anything else that fits nowhere → other.

seniority: student | junior | mid | senior | lead | manager | unspecified.
- An explicit level in the title or ad decides (Junior, Medior/Mid, Senior, Lead, Principal, Staff → lead, Head of / Manager of people → manager).
- student covers internships, traineeships and "študentsko delo" / student work.
- Only when the ad gives no explicit level, required years of experience decide: 0–2 years → junior, 2–5 → mid, 5+ → senior.
- Otherwise unspecified.

workMode: onsite | hybrid | remote | unspecified. Only from what the ad says about where the work happens (e.g. "hybrid", "2 days in the office", "fully remote", "delo od doma", "on-site in Ljubljana"). A city alone doesn't mean onsite. Otherwise unspecified.

location: where this job is based according to the ad. Only the job's own location; never the company's office list, headquarters address, footer or a list of all offices. A job in several cities lists each one: "Ljubljana, Maribor" → cities ["Ljubljana", "Maribor"]. "Remote, Slovenia" → cities [], countries ["SI"]. "Remote within the EU" or "anywhere in Europe" → ["EU"]. A job open in several places lists all their countries; when an EU-wide job also names Slovenia or a Slovenian city, include "SI" too: "Remote in the EU or from our Ljubljana office" → cities ["Ljubljana"], countries ["SI", "EU"]. null if the ad doesn't say where the job is.
World regions are explicit locations, never Slovenia: APAC / Asia-Pacific → ["APAC"], EMEA → ["EMEA"], LATAM / Latin America → ["LATAM"], North America → ["NORAM"]. "APAC, Remote" → cities [], countries ["APAC"]. Never add "SI" for a region unless the ad itself names Slovenia or a Slovenian city: "EMEA, remote, incl. Slovenia" → ["SI", "EMEA"].

listedLocationParsed: the LISTED LOCATION text (from the careers list page) as cities and countries, the same way. null if it is empty.

summary: one plain English sentence in your own words saying what the role does, at most 15 words, e.g. "Builds and runs the Kubernetes platform behind the company's ad products." Never copy sentences from the ad. Never include names, email addresses, phone numbers or other contact details, salaries, or how to apply.`;

export type ClassifyInput = {
  title: string;
  listedLocation: string | null;
  /** The job's ad text; null to classify from the title and listedLocation alone. */
  adText: string | null;
};

/** The user prompt for one job (ad text cut to MAX_AD_CHARS). */
export function classifyPrompt(input: ClassifyInput): string {
  const cap = capText(input.adText ?? NO_AD_TEXT, MAX_AD_CHARS);
  if (cap.truncated) log(`    warning: ad text is ${cap.originalLength} chars; truncated to ${cap.limit}`);
  const adText = cap.text;
  return [`TITLE: ${input.title}`, `LISTED LOCATION: ${input.listedLocation ?? ""}`, "", "=== AD TEXT ===", adText].join("\n");
}

export async function classifyJob(input: ClassifyInput): Promise<DetailClassification> {
  const modelId = process.env.LLM_MODEL;
  if (!modelId) throw new Error("LLM_MODEL is not set (see .env.example)");
  const prompt = classifyPrompt(input);
  const started = Date.now();
  const result = await generateText({
    model: anthropic(modelId),
    output: Output.object({ schema: ClassificationSchema, name: "job_classification" }),
    instructions: INSTRUCTIONS,
    prompt,
    maxOutputTokens: 1_000,
    providerOptions: { anthropic: { structuredOutputMode: "outputFormat" } },
  });
  const { inputTokens, outputTokens } = result.usage;
  log(`    ${modelId}: ${inputTokens} in / ${outputTokens} out tokens, ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return result.output;
}
