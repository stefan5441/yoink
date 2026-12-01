// Detail stage step 9 (design.md): get a job's ad text.
//   page:   render the job's own page, main content only (no nav or footer)
//   anchor: the job's section of the list page that is still open; no request
//   pdf:    download it and extract the text
// Polite: robots.txt before every request, one request at a time with a 1–2 s
// pause per host, 45 s timeout, 1 retry.

import type { Browser, BrowserContext, Frame, Page } from "playwright";
import { extractText } from "unpdf";
import { USER_AGENT, log } from "./config.js";
import type { AdSource } from "./detail-fixture.js";
import { NAV_TIMEOUT_MS, cleanText, handleCookies, isAllowedByRobots, settle, snapshot } from "./render.js";

const MIN_AD_CHARS = 100;
const BLOCKED_RESOURCES = new Set(["image", "font", "media"]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Waits 1–2 s since the last request to the same host finished. */
export class HostThrottle {
  private last = new Map<string, number>();

  async wait(url: string) {
    const prev = this.last.get(new URL(url).host);
    if (prev === undefined) return;
    const delay = prev + 1000 + Math.random() * 1000 - Date.now();
    if (delay > 0) await sleep(delay);
  }

  done(url: string) {
    this.last.set(new URL(url).host, Date.now());
  }
}

// ---------- same-page anchor sections ----------

// Step 1: find the link that opens the job (href ends with #fragment) and click
// it unless it's already expanded. Marks it with data-yoink-anchor.
const CLICK_ANCHOR = (frag: string) => String.raw`((frag) => {
  for (const old of document.querySelectorAll("[data-yoink-anchor]")) old.removeAttribute("data-yoink-anchor");
  const here = location.href.split("#")[0];
  const link = [...document.querySelectorAll("a[href]")].find((a) => {
    const [base, hash] = a.href.split("#");
    return base === here && hash !== undefined && (hash === frag || decodeURIComponent(hash) === frag);
  });
  if (!link) return "missing";
  link.setAttribute("data-yoink-anchor", "1");
  if (link.getAttribute("aria-expanded") === "true") return "open";
  link.click();
  return "clicked";
})(${JSON.stringify(frag)})`;

// Step 2: read the opened section. Order: a visible dialog with the title, the
// element whose id is the fragment, the link's aria-controls target, then the
// smallest ancestor of the link holding the title and some text. A candidate
// holding a link to another job's anchor (others) is never the section.
const READ_ANCHOR = (frag: string, title: string, others: string[]) => String.raw`((frag, title, others) => {
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();
  const t = norm(title);
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const here = location.href.split("#")[0];
  const otherSet = new Set(others);
  const otherJob = (el) => [...el.querySelectorAll("a[href]")].some((a) => {
    const [base, hash] = a.href.split("#");
    return base === here && hash !== undefined && (otherSet.has(hash) || otherSet.has(decodeURIComponent(hash)));
  });
  const good = (el) => el && visible(el) && norm(el.innerText).length > 200 && !otherJob(el);
  for (const d of document.querySelectorAll("[role=dialog], dialog[open], [aria-modal=true], [class*=modal i]")) {
    if (good(d) && norm(d.innerText).includes(t)) return { how: "dialog", text: d.innerText };
  }
  // Some widgets replace the list with the job's view, so the link may be gone by now.
  const byId = document.getElementById(frag) || document.getElementById(decodeURIComponent(frag));
  if (good(byId)) return { how: "id", text: byId.innerText };
  const link = document.querySelector("[data-yoink-anchor]");
  if (!link) return null;
  const controls = link.getAttribute("aria-controls");
  const ctl = controls && document.getElementById(controls);
  if (good(ctl)) return { how: "aria-controls", text: ctl.innerText };
  for (let n = link; n && n !== document.body; n = n.parentElement) {
    if (otherJob(n)) break;
    if (good(n) && norm(n.innerText).includes(t)) return { how: "container", text: n.innerText };
  }
  return null;
})(${JSON.stringify(frag)}, ${JSON.stringify(title)}, ${JSON.stringify(others)})`;

async function readAnchor(listPage: Page, url: string, title: string, otherUrls: readonly string[]): Promise<string> {
  const frag = new URL(url).hash.slice(1);
  const others = otherUrls.map((u) => new URL(u).hash.slice(1)).filter((h) => h && h !== frag);
  for (const frame of listPage.frames()) {
    if (frame !== listPage.mainFrame() && !/^https?:/.test(frame.url())) continue;
    const before = frame.url();
    const state = await frame.evaluate<string>(CLICK_ANCHOR(frag)).catch(() => "missing");
    if (state === "missing") continue;
    await settle(listPage);
    const section = await readSection(frame, frag, title, others);
    await restoreList(listPage, frame, before);
    if (section) return section;
  }
  throw new Error("anchor section not found on the list page");
}

/**
 * Closes a dialog and, when the click only changed the #fragment (a widget
 * showing the job instead of the list), goes back to the list. Same-document
 * history, so no request.
 */
async function restoreList(listPage: Page, frame: Frame, before: string) {
  await listPage.keyboard.press("Escape").catch(() => {});
  const after = frame.url();
  if (after !== before && after.split("#")[0] === before.split("#")[0]) {
    await frame.evaluate("history.back()").catch(() => {});
    await settle(listPage);
  }
}

async function readSection(frame: Frame, frag: string, title: string, others: string[]): Promise<string | null> {
  const found = await frame.evaluate<{ how: string; text: string } | null>(READ_ANCHOR(frag, title, others)).catch(() => null);
  if (!found) return null;
  log(`    section found by ${found.how}`);
  return cleanText(found.text);
}

// ---------- pages and PDFs ----------

class PdfResponse extends Error {}

async function renderPage(context: BrowserContext, url: string): Promise<string> {
  const page = await context.newPage();
  page.setDefaultTimeout(NAV_TIMEOUT_MS);
  try {
    let res;
    try {
      res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
    } catch (err) {
      if (/download is starting/i.test((err as Error).message)) throw new PdfResponse();
      throw err;
    }
    if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()}`);
    if (/application\/pdf/i.test(res?.headers()["content-type"] ?? "")) throw new PdfResponse();
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
    await handleCookies(page);
    return (await snapshot(page)).text;
  } finally {
    await page.close();
  }
}

async function downloadPdf(context: BrowserContext, url: string): Promise<string> {
  const res = await context.request.get(url, { timeout: NAV_TIMEOUT_MS });
  if (!res.ok()) throw new Error(`HTTP ${res.status()}`);
  const body = await res.body();
  if (body.subarray(0, 5).toString() !== "%PDF-") throw new Error("not a PDF");
  const { text } = await extractText(new Uint8Array(body), { mergePages: true });
  return cleanText(text);
}

export class AdFetcher {
  readonly throttle = new HostThrottle();
  private context: BrowserContext | null = null;

  constructor(private browser: Browser) {}

  private async ctx(): Promise<BrowserContext> {
    if (!this.context) {
      this.context = await this.browser.newContext({ userAgent: USER_AGENT, viewport: { width: 1366, height: 900 } });
      await this.context.route("**/*", (route) =>
        BLOCKED_RESOURCES.has(route.request().resourceType()) ? route.abort() : route.continue(),
      );
    }
    return this.context;
  }

  /** One request (plus 1 retry), throttled per host. */
  private async request(url: string, run: () => Promise<string>): Promise<string> {
    for (let attempt = 1; ; attempt++) {
      await this.throttle.wait(url);
      try {
        return await run();
      } catch (err) {
        if (err instanceof PdfResponse || attempt === 2) throw err;
        log(`    fetch failed (${(err as Error).message}), retrying once`);
      } finally {
        this.throttle.done(url);
      }
    }
  }

  /**
   * Gets a job's ad text. listPage is the rendered list page and otherUrls the
   * company's other job URLs, both needed only for anchor jobs. Returns the
   * source actually used (a page may turn out to be a PDF).
   */
  async fetch(
    url: string,
    title: string,
    source: AdSource,
    anchor: { listPage: Page | null; otherUrls: readonly string[] },
  ): Promise<{ text: string; source: AdSource }> {
    let text: string;
    if (source === "anchor") {
      if (!anchor.listPage) throw new Error("anchor job needs the rendered list page");
      text = await readAnchor(anchor.listPage, url, title, anchor.otherUrls);
    } else {
      if (!(await isAllowedByRobots(url))) throw new Error(`robots.txt disallows ${url}`);
      const context = await this.ctx();
      if (source === "page") {
        try {
          text = await this.request(url, () => renderPage(context, url));
        } catch (err) {
          if (!(err instanceof PdfResponse)) throw err;
          source = "pdf";
        }
      }
      if (source === "pdf") text = await this.request(url, () => downloadPdf(context, url));
    }
    if (text!.length < MIN_AD_CHARS) throw new Error(`ad text too short (${text!.length} chars)`);
    return { text: text!, source };
  }

  async close() {
    await this.context?.close();
  }
}
