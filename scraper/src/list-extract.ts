// List stage step 5 (design.md): the LLM finds the job openings in a list
// fixture. Only title, url and listedLocation: classification happens later,
// in the detail stage, from the job's own ad.

import { anthropic } from "@ai-sdk/anthropic";
import { Output, generateText } from "ai";
import { z } from "zod";
import { log, type Company } from "./config.js";
import { LINKS_MARK, TEXT_MARK, formatLinks, type ListFixture } from "./list-fixture.js";
import { validateListJobs, type ListedJob } from "./list-validate.js";
import { capText } from "./text-cap.js";

/** The user prompt for one careers page (page text cut to MAX_LLM_TEXT_CHARS). */
export function listPrompt(company: Pick<Company, "name">, fixture: ListFixture): string {
  const cap = capText(fixture.text);
  if (cap.truncated) log(`  warning: page text is ${cap.originalLength} chars; truncated to ${cap.limit}`);
  return [
    `Company: ${company.name}`,
    `Careers page: ${fixture.url}`,
    "",
    TEXT_MARK,
    cap.text,
    "",
    LINKS_MARK,
    ...formatLinks(fixture.links),
  ].join("\n");
}

const FoundJobsSchema = z.object({
  jobs: z.array(
    z.object({
      title: z.string().describe("Job title exactly as published. Never translated or reworded."),
      url: z
        .string()
        .nullable()
        .describe("The link from LINKS that opens this job, copied exactly. null if the job has no link of its own."),
      listedLocation: z
        .string()
        .nullable()
        .describe("The job's own location text as written on the list page. null if its entry shows none."),
    }),
  ),
});

const INSTRUCTIONS = `You read the text and links of one company's careers page and list the job openings on it.

The company hires in Slovenia but may be based anywhere; the page may be in Slovenian or English. TEXT is the page's visible main content. It may contain markers for later pages of the list ("--- page 2: <url> ---") and for embedded job boards ("--- embedded frame: <url> ---"); both belong to the same careers page. LINKS lists the page's links as "link text | url".

List every real job opening the page shows, including non-IT jobs and jobs outside Slovenia. List each opening once, even if it appears twice on the page (e.g. in a featured block and in the full list). The same title with a different location or a different link is a separate opening.

Do not list:
- open or spontaneous applications and talent networks, even when they name a role ("Open application", "Spontana prijava", "General application", "Send us your CV", "Don't see your role?", "Senior ML Engineer - Open Application", "Join our Software Engineer Talent Network")
- blog posts, news, departments, teams, benefits, events, filter options or job counts
- openings at other companies (e.g. a "jobs at our partner company" teaser)
Never invent jobs. If the page lists no openings, return an empty list.

Fields:
- title: exactly as published, in the original language and spelling. Never translate, shorten or reword it. Don't add a location, department or contract type that isn't part of the published title.
- url: the link from LINKS that opens this job's ad, copied exactly. Match it by its link text, or by the job's position on the page when several links share the same text (e.g. "Apply", "View Job Ad"; their order follows the jobs in TEXT). A same-page anchor (careers page url + "#...") counts when that is how the page opens the job. null if the job has no link of its own. Never make up or edit a URL.
- listedLocation: the job's own location text as written in its card or row (e.g. "Ljubljana, Slovenia", "Remote", "Ljubljana • Barcelona, Spain"), without labels like "Location:". Only from the job's own entry: never from office lists, addresses, filters, headings or the footer. null if the job's entry shows no location.`;

export async function findJobs(
  company: Company,
  fixture: ListFixture,
): Promise<{ jobs: ListedJob[]; warnings: string[] }> {
  const modelId = process.env.LLM_MODEL;
  if (!modelId) throw new Error("LLM_MODEL is not set (see .env.example)");
  if (fixture.text.length === 0) log("  warning: fixture text is empty");
  const prompt = listPrompt(company, fixture);

  const started = Date.now();
  const result = await generateText({
    model: anthropic(modelId),
    output: Output.object({ schema: FoundJobsSchema, name: "careers_page_jobs" }),
    instructions: INSTRUCTIONS,
    prompt,
    maxOutputTokens: 16_000,
    providerOptions: { anthropic: { structuredOutputMode: "outputFormat" } },
  });
  const { inputTokens, outputTokens } = result.usage;
  log(`  ${modelId}: ${inputTokens} in / ${outputTokens} out tokens, ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return validateListJobs(
    result.output.jobs,
    fixture.links.map((l) => l.url),
    fixture.url,
  );
}
