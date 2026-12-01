// Phase 1a extraction prototype.
//
//   pnpm extract <slug...>                 render, save fixture, extract
//   pnpm extract <slug...> --fetch-only    render and save fixture only
//   pnpm extract <slug...> --from-fixture  extract from saved fixture, no site request
//
// Jobs are printed as JSON on stdout; logs go to stderr.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { anthropic } from "@ai-sdk/anthropic";
import { Output, generateText } from "ai";
import { chromium, type Browser, type Frame } from "playwright";
import robotsParser from "robots-parser";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import {
  CATEGORIES,
  CATEGORY_IDS,
  SENIORITIES,
  WORK_MODES,
  groupForCategory,
  isInSlovenia,
  normalizeTitle,
  resolveJobUrl,
  resolveLocation,
} from "./taxonomy.js";

export const SCRAPER_DIR = path.resolve(import.meta.dirname, "..");
const REPO_DIR = path.resolve(SCRAPER_DIR, "..");
// Scratch fixtures, overwritten on every fetch. Never point this at eval/fixtures/,
// which holds the frozen eval inputs (see src/eval-add.ts).
const FIXTURES_DIR = path.join(SCRAPER_DIR, "fixtures");
const USER_AGENT = "JobBot/1.0 (+https://yoink.netlify.app/bot)";
const NAV_TIMEOUT_MS = 45_000;
const MAX_LOAD_MORE_CLICKS = 10;
const LARGE_TEXT_CHARS = 150_000;

const log = (...args: unknown[]) => console.error(...args);

// ---------- config ----------

export type Company = { slug: string; name: string; careersUrl: string; enabled: boolean };

export async function loadCompanies(): Promise<Company[]> {
  const raw = await readFile(path.join(SCRAPER_DIR, "companies.yaml"), "utf8");
  const list = parseYaml(raw) as Company[];
  if (!Array.isArray(list)) throw new Error("companies.yaml must be a list");
  return list;
}

export function loadEnv() {
  try {
    process.loadEnvFile(path.join(REPO_DIR, ".env"));
  } catch {
    // No .env file: rely on the real environment (e.g. CI secrets).
  }
}

// ---------- fixtures ----------

export type Fixture = {
  slug: string;
  url: string;
  fetchedAt: string;
  text: string;
  links: { text: string; url: string }[];
};

const TEXT_MARK = "=== TEXT ===";
const LINKS_MARK = "=== LINKS ===";

export function fixturePath(slug: string) {
  return path.join(FIXTURES_DIR, `${slug}.txt`);
}

function formatFixture(f: Fixture): string {
  return [
    `# slug: ${f.slug}`,
    `# url: ${f.url}`,
    `# fetchedAt: ${f.fetchedAt}`,
    TEXT_MARK,
    f.text,
    LINKS_MARK,
    ...f.links.map((l) => `${l.text} | ${l.url}`),
    "",
  ].join("\n");
}

export function parseFixture(raw: string): Fixture {
  const textAt = raw.indexOf(TEXT_MARK);
  const linksAt = raw.indexOf(LINKS_MARK);
  if (textAt < 0 || linksAt < 0) throw new Error("fixture is missing TEXT or LINKS section");
  const header = Object.fromEntries(
    raw
      .slice(0, textAt)
      .split("\n")
      .map((l) => l.match(/^# (\w+): (.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2].trim()]),
  );
  const links = raw
    .slice(linksAt + LINKS_MARK.length)
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.lastIndexOf(" | ");
      return i < 0 ? { text: "", url: l } : { text: l.slice(0, i), url: l.slice(i + 3) };
    });
  return {
    slug: header.slug ?? "",
    url: header.url ?? "",
    fetchedAt: header.fetchedAt ?? "",
    text: raw.slice(textAt + TEXT_MARK.length, linksAt).trim(),
    links,
  };
}

// ---------- render ----------

async function checkRobots(url: string): Promise<void> {
  const robotsUrl = new URL("/robots.txt", url).href;
  let body = "";
  try {
    const res = await fetch(robotsUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) body = await res.text();
  } catch (err) {
    log(`  robots.txt unreachable (${(err as Error).message}), treating as allowed`);
  }
  const robots = robotsParser(robotsUrl, body);
  if (robots.isDisallowed(url, USER_AGENT)) {
    throw new Error(`robots.txt disallows ${url} for JobBot`);
  }
}

// Browser-side code is passed as strings so the bundler can't inject helpers
// that don't exist in the page.

const REMOVE_OVERLAYS = String.raw`(() => {
  const keep = document.querySelector("main") || document.body;
  const sel = [
    "#onetrust-consent-sdk", "#CybotCookiebotDialog", "#usercentrics-root", ".cc-window",
    "[id*=cookie i]", "[class*=cookie i]", "[id*=consent i]", "[class*=consent i]",
    "[id*=gdpr i]", "[class*=gdpr i]",
  ].join(",");
  let removed = 0;
  for (const el of document.querySelectorAll(sel)) {
    if (el === document.body || el === document.documentElement || el.contains(keep)) continue;
    el.remove();
    removed++;
  }
  document.documentElement.style.overflow = "auto";
  document.body.style.overflow = "auto";
  return removed;
})()`;

const CLICK_LOAD_MORE = String.raw`(() => {
  const re = /^\s*(load more|show more|see more|view more|more jobs|more positions|naloži več|prikaži več|več)\b/i;
  const els = document.querySelectorAll("button, [role=button], a:not([href]), a[href='#'], a[href^='javascript']");
  for (const el of els) {
    const text = (el.innerText || "").trim();
    if (!text || text.length > 40 || !re.test(text)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || el.disabled) continue;
    el.click();
    return text;
  }
  return null;
})()`;

const SCROLL_TO_BOTTOM = `window.scrollTo(0, document.body.scrollHeight)`;

const EXTRACT_CONTENT = String.raw`(() => {
  const main = document.querySelector("main");
  const root = main && main.innerText.trim().length > 200 ? main : document.body;
  const chrome = root.querySelectorAll(
    "nav, [role=navigation], [role=banner], [role=contentinfo], script, style, noscript, svg, header, footer"
  );
  for (const el of chrome) {
    const tag = el.tagName.toLowerCase();
    // header/footer inside an article or section can be part of a job card.
    if ((tag === "header" || tag === "footer") && el.parentElement && el.parentElement.closest("article, section, li")) continue;
    el.remove();
  }
  const text = root.innerText;
  const seen = new Set();
  const links = [];
  const here = location.href.split("#")[0];
  for (const a of root.querySelectorAll("a[href]")) {
    const href = a.href;
    if (!/^https?:/i.test(href)) continue;
    // Same-page links count only with a real fragment: some widgets open jobs at #op-123.
    if (href === here || href === here + "#") continue;
    const label = (a.innerText || a.getAttribute("aria-label") || a.title || "")
      .replace(/\s+/g, " ").trim().slice(0, 200);
    const key = label + "\u0000" + href;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ text: label, url: href });
  }
  return { text, links };
})()`;

function cleanText(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type PageContent = { text: string; links: { text: string; url: string }[] };

async function renderOnce(browser: Browser, url: string): Promise<PageContent> {
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    viewport: { width: 1366, height: 900 },
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(NAV_TIMEOUT_MS);
    const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
    if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()}`);
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});

    const removed = await page.evaluate<number>(REMOVE_OVERLAYS);
    if (removed) log(`  removed ${removed} cookie/consent element(s)`);

    // Lazy lists and "Load more" buttons.
    for (let i = 0; i < 3; i++) {
      await page.evaluate(SCROLL_TO_BOTTOM);
      await page.waitForTimeout(700);
    }
    for (let i = 0; i < MAX_LOAD_MORE_CLICKS; i++) {
      const clicked = await page.evaluate<string | null>(CLICK_LOAD_MORE);
      if (!clicked) break;
      log(`  clicked "${clicked}"`);
      await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
      await page.waitForTimeout(800);
      await page.evaluate(SCROLL_TO_BOTTOM);
    }

    const parts: string[] = [];
    const links: PageContent["links"] = [];
    const frames: Frame[] = [page.mainFrame(), ...page.mainFrame().childFrames()];
    for (const frame of frames) {
      const frameUrl = frame.url();
      if (frame !== page.mainFrame() && !/^https?:/.test(frameUrl)) continue;
      let content: PageContent;
      try {
        content = await frame.evaluate<PageContent>(EXTRACT_CONTENT);
      } catch {
        continue; // detached or blocked frame
      }
      const text = cleanText(content.text);
      if (frame !== page.mainFrame()) {
        if (text.length < 50) continue;
        parts.push(`--- embedded frame: ${frameUrl} ---`);
      }
      parts.push(text);
      links.push(...content.links);
    }
    return { text: parts.join("\n\n"), links };
  } finally {
    await context.close();
  }
}

async function render(browser: Browser, company: Company): Promise<Fixture> {
  await checkRobots(company.careersUrl);
  let content: PageContent;
  try {
    content = await renderOnce(browser, company.careersUrl);
  } catch (err) {
    log(`  render failed (${(err as Error).message}), retrying once`);
    content = await renderOnce(browser, company.careersUrl);
  }
  return {
    slug: company.slug,
    url: company.careersUrl,
    fetchedAt: new Date().toISOString(),
    text: content.text,
    links: content.links,
  };
}

// ---------- LLM extraction ----------

const JobSchema = z.object({
  title: z.string().describe("Job title exactly as published. Do not translate or reword."),
  url: z
    .string()
    .nullable()
    .describe("The job's own ad URL, taken from the LINKS list. null if the job has no link of its own."),
  category: z.enum(CATEGORY_IDS).describe("Category id from the taxonomy."),
  seniority: z.enum(SENIORITIES),
  workMode: z.enum(WORK_MODES),
  city: z
    .string()
    .nullable()
    .describe("City as published (e.g. Ljubljana, Maribor). null if the job gives none."),
  countries: z
    .array(z.string())
    .describe('ISO 3166-1 alpha-2 codes (e.g. "SI", "HR"), or "EU" for EU-wide remote. Empty if the job gives no location.'),
  locationInferred: z
    .boolean()
    .describe("true if the job itself states no location (no city, country or remote region)."),
  summary: z
    .string()
    .describe("Our own one-line English summary of the role, max ~20 words. Never copied text, no contact details."),
});

const ExtractionSchema = z.object({ jobs: z.array(JobSchema) });
type ExtractedJob = z.infer<typeof JobSchema>;

function buildInstructions(): string {
  const groupLabels: Record<string, string> = {
    engineering: "Engineering",
    design: "Design",
    product: "Product & Delivery",
    it_ops: "IT Operations",
    business: "Business",
  };
  const taxonomy = Object.entries(groupLabels)
    .map(([group, label]) => {
      const cats = Object.entries(CATEGORIES)
        .filter(([, c]) => c.group === group)
        .map(([id, c]) => `  - ${id}: ${c.label}`)
        .join("\n");
      return `${label}:\n${cats}`;
    })
    .join("\n");

  return `You read the text of one company's careers page and list every job opening on it.

The page text comes from a careers page in Slovenia, in Slovenian or English. Links from the page are listed as "link text | url".

Return every job the page lists, including non-IT jobs and jobs outside Slovenia. Do not invent jobs. Skip things that are not openings (e.g. "Open application" / "Spontana prijava" without a specific role, benefits, blog posts). If the page lists no jobs, return an empty array.

Fields:
- title: exactly as published, in the original language. Never translate.
- url: the job's own ad link from the LINKS list, matched by its link text. null if the job has no link of its own. Never make up a URL.
- category: one id from the taxonomy below.
- seniority: student | junior | mid | senior | lead | manager | unspecified.
- workMode: onsite | hybrid | remote | unspecified.
- city: as published, taken only from the job's own location (its card, row or ad). Never take it from office lists, addresses, footers or "our offices" sections. null if the job gives none.
- countries: ISO 3166-1 alpha-2 codes; "EU" for remote anywhere in the EU.
- A job with several locations: list every country, and set city to the Slovenian city if there is one, otherwise the first city listed.
- locationInferred: false if the job states its own location. If it states none, set locationInferred true, city null and countries [] (the job is then assumed to be in Slovenia).
- summary: one short English sentence in your own words about what the role does. Never copy sentences from the page. Never include names, emails or phone numbers.

Taxonomy (category ids by group):
${taxonomy}

Classification rules:
- Never guess. If the role is unclear, use "general" for engineering roles or "other" for business roles, and "unspecified" for seniority or work mode that isn't stated.
- A team or domain named in the title decides the category, even on a generic title: "Software Developer, Data - Analytics Team" is data_analytics, "Software Engineer (Platform)" is devops, "Developer - Mobile" is mobile, "Data Engineering Team" is data_engineering.
- general: engineering ads like "Software Developer" or "Razvijalec programske opreme" that name neither a part of the stack, a team or domain, nor a technology.
- fullstack: only when the ad says full-stack, or asks for both frontend and backend work.
- Technology hints, when the title or ad names the stack and no team/domain decides it:
  | Technology | Category |
  | React, Angular, Vue, Svelte, TypeScript UI work | frontend |
  | iOS, Android, Swift, Kotlin (Android), Flutter, React Native | mobile |
  | Java, .NET / C#, PHP, Python, Go, Node.js, Ruby (without frontend work) | backend |
  | Drupal, WordPress, Magento | backend |
  | Kubernetes, AWS / Azure / GCP, Terraform, CI/CD, SRE | devops |
  | Spark, Airflow, dbt, ETL, data pipelines | data_engineering |
  | ML, computer vision, NLP, LLMs | data_science |
  | SQL reporting, Power BI, Tableau, Looker, dashboards | data_analytics |
  | Selenium, Cypress, Playwright, test automation | qa |
  | C / C++ firmware, FPGA, PCB, microcontrollers | embedded |
  | Unity, Unreal, game engines | gamedev |
- Engineering Manager, CTO and Head of Engineering: an engineering category (usually "general") with seniority "manager".
- student: internships, "študentsko delo", "študent", working-student roles.
- lead: Lead, Principal, Staff, Tech Lead, Vodja ekipe.
- manager: people managers and heads of departments.
- Seniority comes from the title or explicit requirements. Years of experience alone: 0-2 junior, 2-5 mid, 5+ senior. Otherwise "unspecified".
- workMode: only if the page says so (on-site / hybrid / remote / "delo od doma"). Otherwise "unspecified".`;
}

export type OutputJob = {
  title: string;
  url: string;
  group: string;
  category: string;
  seniority: string;
  workMode: string;
  city: string | null;
  countries: string[];
  locationInferred: boolean;
  inSlovenia: boolean;
  summary: string;
};

function postProcess(
  jobs: ExtractedJob[],
  fixture: Fixture,
): { jobs: OutputJob[]; warnings: string[] } {
  const warnings: string[] = [];
  const pageLinks = fixture.links.map((l) => l.url);
  const seen = new Set<string>();
  const out: OutputJob[] = [];
  for (const job of jobs) {
    const title = job.title.trim();
    const { city, countries, locationInferred } = resolveLocation(job);
    const resolved = resolveJobUrl(job.url, pageLinks, fixture.url);
    if (resolved.warning) warnings.push(`${title}: ${resolved.warning}`);
    // Same title + city with different ad URLs are separate openings (e.g. two teams).
    const key = `${normalizeTitle(title)}|${(city ?? "").toLowerCase()}|${resolved.url}`;
    if (seen.has(key)) {
      warnings.push(`dropped duplicate: ${title}${city ? ` (${city})` : ""}`);
      continue;
    }
    seen.add(key);
    out.push({
      title,
      url: resolved.url,
      group: groupForCategory(job.category),
      category: job.category,
      seniority: job.seniority,
      workMode: job.workMode,
      city,
      countries,
      locationInferred,
      inSlovenia: isInSlovenia(countries),
      summary: job.summary.trim(),
    });
  }
  return { jobs: out, warnings };
}

export async function extractJobs(company: Company, fixture: Fixture) {
  const modelId = process.env.LLM_MODEL;
  if (!modelId) throw new Error("LLM_MODEL is not set (see .env.example)");
  if (fixture.text.length > LARGE_TEXT_CHARS) {
    log(`  warning: page text is ${fixture.text.length} chars; sending it all`);
  }
  if (fixture.text.length === 0) log("  warning: fixture text is empty");

  const prompt = [
    `Company: ${company.name}`,
    `Careers page: ${fixture.url}`,
    "",
    TEXT_MARK,
    fixture.text,
    "",
    LINKS_MARK,
    ...fixture.links.map((l) => `${l.text} | ${l.url}`),
  ].join("\n");

  const started = Date.now();
  const result = await generateText({
    model: anthropic(modelId),
    output: Output.object({ schema: ExtractionSchema, name: "careers_page_jobs" }),
    instructions: buildInstructions(),
    prompt,
    maxOutputTokens: 16_000,
    providerOptions: { anthropic: { structuredOutputMode: "outputFormat" } },
  });
  const { inputTokens, outputTokens } = result.usage;
  log(`  ${modelId}: ${inputTokens} in / ${outputTokens} out tokens, ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return postProcess(result.output.jobs, fixture);
}

// ---------- CLI ----------

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      "fetch-only": { type: "boolean", default: false },
      "from-fixture": { type: "boolean", default: false },
    },
  });
  const fetchOnly = values["fetch-only"];
  const fromFixture = values["from-fixture"];
  if (positionals.length === 0 || (fetchOnly && fromFixture)) {
    log("usage: pnpm extract <slug...> [--fetch-only | --from-fixture]");
    process.exit(2);
  }

  loadEnv();
  const companies = await loadCompanies();
  const bySlug = new Map(companies.map((c) => [c.slug, c]));
  const unknown = positionals.filter((s) => !bySlug.has(s));
  if (unknown.length) {
    log(`unknown slug(s): ${unknown.join(", ")}`);
    process.exit(2);
  }

  const browser = fromFixture ? null : await chromium.launch();
  try {
    for (const slug of positionals) {
      const company = bySlug.get(slug)!;
      log(`[${slug}] ${company.careersUrl}`);
      try {
        if (!company.enabled) log("  note: company is disabled in companies.yaml");
        let fixture: Fixture;
        if (browser) {
          fixture = await render(browser, company);
          await writeFile(fixturePath(slug), formatFixture(fixture));
          log(`  saved ${path.relative(REPO_DIR, fixturePath(slug))} (${fixture.text.length} chars, ${fixture.links.length} links)`);
        } else {
          fixture = parseFixture(await readFile(fixturePath(slug), "utf8"));
          log(`  loaded fixture from ${fixture.fetchedAt}`);
        }
        if (fetchOnly) continue;
        const { jobs, warnings } = await extractJobs(company, fixture);
        for (const w of warnings) log(`  warn: ${w}`);
        console.log(JSON.stringify({ slug, jobCount: jobs.length, jobs, warnings }, null, 2));
      } catch (err) {
        log(`  FAILED: ${(err as Error).message}`);
        process.exitCode = 1;
      }
    }
  } finally {
    await browser?.close();
  }
}

// Run the CLI only when this file is executed, not when imported (e.g. by eval.ts).
if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  await main();
}
