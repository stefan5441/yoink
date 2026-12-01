// Renders a careers list page the way a visitor sees it: accepts or removes the
// cookie banner, expands the list (Load more / Show all, next page, scroll)
// up to maxPages pages or batches until nothing new appears, and collects the main
// content text plus links of the page and of any embedded job-board iframes.

import type { Browser, Frame, Page } from "playwright";
import robotsParser from "robots-parser";
import { USER_AGENT, log } from "./config.js";
import type { Link } from "./list-fixture.js";

const NAV_TIMEOUT_MS = 45_000;
const MIN_FRAME_TEXT = 50;

// ---------- robots.txt ----------

type Robots = ReturnType<typeof robotsParser>;
const robotsCache = new Map<string, Promise<Robots>>();

async function fetchRobots(origin: string): Promise<Robots> {
  const robotsUrl = `${origin}/robots.txt`;
  let body = "";
  try {
    const res = await fetch(robotsUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) body = await res.text();
  } catch (err) {
    log(`  robots.txt unreachable at ${origin} (${(err as Error).message}), treating as allowed`);
  }
  return robotsParser(robotsUrl, body);
}

/** robots.txt check for JobBot, cached per origin for the whole run. */
export async function isAllowedByRobots(url: string): Promise<boolean> {
  const origin = new URL(url).origin;
  if (!robotsCache.has(origin)) robotsCache.set(origin, fetchRobots(origin));
  const robots = await robotsCache.get(origin)!;
  return !robots.isDisallowed(url, USER_AGENT);
}

// ---------- browser-side scripts ----------
// Passed as strings so the bundler can't inject helpers that don't exist in the page.

const ACCEPT_COOKIES = String.raw`(() => {
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const known = [
    "#onetrust-accept-btn-handler",
    "#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll",
    "#CybotCookiebotDialogBodyButtonAccept",
    "#CybotCookiebotDialogBodyLevelButtonAccept",
    ".cky-btn-accept", "#cookie_action_close_header", "#cn-accept-cookie", ".cmplz-accept",
    "#wt-cli-accept-all-btn", ".cc-allow", ".cc-accept-all", "[data-cookiefirst-action=accept]",
    "#didomi-notice-agree-button", ".iubenda-cs-accept-btn", "#accept-cookies",
  ];
  for (const sel of known) {
    const el = document.querySelector(sel);
    if (el && visible(el)) { el.click(); return sel; }
  }
  const uc = document.querySelector("#usercentrics-root");
  const ucBtn = uc && uc.shadowRoot && uc.shadowRoot.querySelector("[data-testid=uc-accept-all-button]");
  if (ucBtn) { ucBtn.click(); return "usercentrics"; }
  const re = /^(accept|accept all|accept all cookies|accept cookies|allow all|allow all cookies|allow cookies|i agree|agree|got it|ok|okay|sprejmi|sprejmi vse|sprejmi piškotke|sprejmem|strinjam se|dovoli vse|v redu|razumem)$/i;
  const boxes = document.querySelectorAll(
    "[id*=cookie i], [class*=cookie i], [id*=consent i], [class*=consent i], [id*=gdpr i], [class*=gdpr i], [aria-label*=cookie i], [role=dialog]"
  );
  for (const box of boxes) {
    for (const el of box.querySelectorAll("button, a, [role=button], input[type=button], input[type=submit]")) {
      const t = (el.innerText || el.value || "").replace(/\s+/g, " ").trim().replace(/[.!]$/, "");
      if (t && re.test(t) && visible(el)) { el.click(); return t; }
    }
  }
  return null;
})()`;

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

// Clicks a visible "Load more" / "Show all" style button. Returns its label or null.
const CLICK_LOAD_MORE = String.raw`(() => {
  const re = new RegExp([
    "^(load|show|see|view|display)\\s+(more|all)(\\s+(jobs?|positions?|open positions|openings?|roles?|vacancies|results|offers))?(\\s*\\(\\d+\\))?$",
    "^more\\s+(jobs|positions|openings|roles|vacancies)$",
    "^(naloži|prikaži|pokaži|poglej)\\s+(več|vse)(\\s+[\\p{L} ]{0,25})?(\\s*\\(\\d+\\))?$",
    "^več\\s+(delovnih mest|prostih delovnih mest|oglasov|zaposlitev|pozicij)$",
    "^(več|more)$",
  ].join("|"), "iu");
  const skip = /slick|swiper|carousel|slider|glide|splide|owl-|flickity|gallery|testimonial/i;
  const inSkipped = (el) => {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (skip.test((n.className && n.className.baseVal !== undefined ? n.className.baseVal : n.className) || "") || skip.test(n.id || "")) return true;
    }
    return false;
  };
  const els = document.querySelectorAll(
    "button, [role=button], a:not([href]), a[href='#'], a[href^='javascript'], input[type=button]"
  );
  for (const el of els) {
    const text = (el.innerText || el.value || "").replace(/\s+/g, " ").trim();
    if (!text || text.length > 50 || !re.test(text)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    if (el.getAttribute("aria-expanded") === "true" || inSkipped(el)) continue;
    el.click();
    return text;
  }
  return null;
})()`;

// Finds a "next page" control and marks it with data-yoink-next. Returns
// { label, href } (href only for real links) or null. Clicking is a second step,
// so the caller can check robots.txt for href first.
const FIND_NEXT_PAGE = String.raw`(() => {
  for (const old of document.querySelectorAll("[data-yoink-next]")) old.removeAttribute("data-yoink-next");
  const skip = /slick|swiper|carousel|slider|glide|splide|owl-|flickity|gallery|testimonial|lightbox/i;
  const pagerSel = "[class*=pagina i], [class*=pager i], [id*=pagina i], [aria-label*=pagina i], nav";
  const cls = (n) => (n.className && n.className.baseVal !== undefined ? n.className.baseVal : n.className) || "";
  const usable = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (el.disabled || el.getAttribute("aria-disabled") === "true" || /\bdisabled\b/i.test(cls(el))) return false;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      if (skip.test(cls(n)) || skip.test(n.id || "")) return false;
    }
    return true;
  };
  const label = (el) => (el.innerText || el.getAttribute("aria-label") || el.title || "").replace(/\s+/g, " ").trim();
  const wordRe = /^(next|next page|go to next page|naprej|naslednja|naslednja stran|naslednje)$/i;
  const symbolRe = /^(›|»|>|→|⟩|❯)$/;
  const pick = (el) => {
    el.setAttribute("data-yoink-next", "1");
    const href = el.tagName === "A" && /^https?:/i.test(el.href) && el.href.split("#")[0] !== location.href.split("#")[0] ? el.href : null;
    return { label: label(el) || "next", href };
  };
  const cands = [...document.querySelectorAll("a, button, [role=button]")];
  for (const el of cands) {
    if (!usable(el)) continue;
    const text = label(el);
    const aria = (el.getAttribute("aria-label") || "").trim();
    if ((el.getAttribute("rel") || "").split(/\s+/).includes("next")) return pick(el);
    if (wordRe.test(text) || wordRe.test(aria)) return pick(el);
    if (symbolRe.test(text) && el.closest(pagerSel)) return pick(el);
  }
  // Numbered pagination without a "next" control: click current page + 1.
  for (const pager of document.querySelectorAll(pagerSel)) {
    const cur = pager.querySelector("[aria-current=page], [aria-current=true], .active, .current, [class*=active], [class*=current], [aria-selected=true]");
    const n = cur ? parseInt((cur.innerText || "").trim(), 10) : NaN;
    if (!Number.isFinite(n)) continue;
    for (const el of pager.querySelectorAll("a, button, [role=button]")) {
      if (label(el) === String(n + 1) && usable(el)) return pick(el);
    }
  }
  return null;
})()`;

const CLICK_MARKED_NEXT = `(() => { const el = document.querySelector("[data-yoink-next]"); if (!el) return false; el.click(); return true; })()`;

const SCROLL_TO_BOTTOM = `window.scrollTo(0, document.body.scrollHeight)`;

// Main content text and links, without nav, header and footer. Doesn't change
// the DOM for good: chrome is hidden only while innerText is read, so the next
// expansion round still has its pagination controls.
const EXTRACT_CONTENT = String.raw`(() => {
  const main = document.querySelector("main, [role=main]");
  const root = main && main.innerText.trim().length > 200 ? main : document.body;
  const chrome = [...root.querySelectorAll("nav, [role=navigation], [role=banner], [role=contentinfo], header, footer")]
    .filter((el) => {
      const tag = el.tagName.toLowerCase();
      // header/footer inside an article, section or list item can be part of a job card.
      return !((tag === "header" || tag === "footer") && el.parentElement && el.parentElement.closest("article, section, li"));
    });
  const saved = chrome.map((el) => [el, el.style.getPropertyValue("display"), el.style.getPropertyPriority("display")]);
  for (const el of chrome) el.style.setProperty("display", "none", "important");
  let text;
  try {
    text = root.innerText;
  } finally {
    for (const [el, value, prio] of saved) {
      if (value) el.style.setProperty("display", value, prio);
      else el.style.removeProperty("display");
    }
  }
  const here = location.href.split("#")[0];
  const seen = new Set();
  const links = [];
  for (const a of root.querySelectorAll("a[href]")) {
    if (chrome.some((c) => c.contains(a))) continue;
    const href = a.href;
    if (!/^https?:/i.test(href)) continue;
    // Same-page links count only with a real fragment: some widgets open jobs at #op-123.
    if (href === here || href === here + "#") continue;
    const label = (a.innerText || a.getAttribute("aria-label") || a.title || "").replace(/\s+/g, " ").trim().slice(0, 200);
    const key = label + "\u0000" + href;
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ text: label, url: href });
  }
  return { text, links };
})()`;

// ---------- node side ----------

export function cleanText(text: string): string {
  return text
    .split("\n")
    .map((l) => l.replace(/[ \t\u00a0]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type Snapshot = { url: string; text: string; links: Link[] };

const linkKey = (l: Link) => `${l.text}\u0000${l.url}`;

async function inFrames<T>(page: Page, script: string, accept: (r: T) => boolean): Promise<{ frame: Frame; result: T } | null> {
  for (const frame of page.frames()) {
    if (frame !== page.mainFrame() && !/^https?:/.test(frame.url())) continue;
    try {
      const result = await frame.evaluate<T>(script);
      if (accept(result)) return { frame, result };
    } catch {
      // detached, navigating or cross-origin-blocked frame
    }
  }
  return null;
}

async function settle(page: Page) {
  await page.waitForTimeout(600);
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
  await page.waitForTimeout(400);
}

async function handleCookies(page: Page) {
  const accepted = await inFrames<string | null>(page, ACCEPT_COOKIES, (r) => r !== null);
  if (accepted) {
    log(`  cookie banner: clicked "${accepted.result}"`);
    await settle(page);
  }
  const removed = await page.evaluate<number>(REMOVE_OVERLAYS).catch(() => 0);
  if (removed) log(`  removed ${removed} cookie/consent element(s)`);
}

async function snapshot(page: Page): Promise<Snapshot> {
  const parts: string[] = [];
  const links: Link[] = [];
  for (const frame of page.frames()) {
    const isMain = frame === page.mainFrame();
    if (!isMain && !/^https?:/.test(frame.url())) continue;
    let content: { text: string; links: Link[] };
    try {
      content = await frame.evaluate<{ text: string; links: Link[] }>(EXTRACT_CONTENT);
    } catch {
      continue;
    }
    const text = cleanText(content.text);
    if (!isMain) {
      if (text.length < MIN_FRAME_TEXT && content.links.length === 0) continue;
      parts.push(`--- embedded frame: ${frame.url()} ---`);
    }
    parts.push(text);
    links.push(...content.links);
  }
  return { url: page.url(), text: parts.join("\n\n"), links };
}

type Action = { kind: "more" | "next" | "scroll"; label: string };

async function expandOnce(page: Page): Promise<Action> {
  const more = await inFrames<string | null>(page, CLICK_LOAD_MORE, (r) => r !== null);
  if (more) return { kind: "more", label: more.result! };

  const next = await inFrames<{ label: string; href: string | null } | null>(page, FIND_NEXT_PAGE, (r) => r !== null);
  if (next) {
    const { label, href } = next.result!;
    const sameHost = !href || new URL(href).host === new URL(next.frame.url()).host;
    if (href && !sameHost) {
      log(`  not following next-page link to another host: ${href}`);
    } else if (href && !(await isAllowedByRobots(href))) {
      log(`  robots.txt disallows next page ${href}`);
    } else if (await next.frame.evaluate<boolean>(CLICK_MARKED_NEXT).catch(() => false)) {
      return { kind: "next", label: href ?? label };
    }
  }

  await page.evaluate(SCROLL_TO_BOTTOM).catch(() => {});
  return { kind: "scroll", label: "scroll" };
}

async function renderOnce(browser: Browser, url: string, maxPages: number): Promise<{ text: string; links: Link[] }> {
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
    await handleCookies(page);

    // Lazy-loaded lists render on scroll.
    for (let i = 0; i < 3; i++) {
      await page.evaluate(SCROLL_TO_BOTTOM).catch(() => {});
      await page.waitForTimeout(500);
    }

    // Each snapshot is the page's current state. When a round replaces the
    // content (classic pagination), the previous state is kept as its own page.
    const pages: Snapshot[] = [];
    let current = await snapshot(page);
    const seen = new Set(current.links.map((l) => l.url));
    // The initial load is the first page; each round loads at most one more.
    const maxRounds = maxPages - 1;
    for (let round = 1; round <= maxRounds; round++) {
      const action = await expandOnce(page);
      await settle(page);
      if (action.kind === "next") await handleCookies(page);
      const next = await snapshot(page);
      const newLinks = next.links.filter((l) => !seen.has(l.url)).length;
      const grew = newLinks > 0 || next.text.length > current.text.length + 20;
      if (!grew || (action.kind === "next" && newLinks === 0)) {
        if (action.kind !== "scroll") log(`  round ${round}: "${action.label}" added nothing, stopping`);
        break;
      }
      log(`  round ${round}: ${action.kind} "${action.label}" (+${newLinks} links)`);
      const nextUrls = new Set(next.links.map((l) => l.url));
      const appended = current.links.every((l) => nextUrls.has(l.url));
      if (!appended) pages.push(current);
      current = next;
      for (const l of next.links) seen.add(l.url);
      if (round === maxRounds) log(`  stopped at maxPages (${maxPages}); the list may be longer`);
    }
    pages.push(current);

    const text = pages
      .map((p, i) => (i === 0 ? p.text : `--- page ${i + 1}: ${p.url} ---\n${p.text}`))
      .join("\n\n");
    const linkSeen = new Set<string>();
    const links = pages.flatMap((p) => p.links).filter((l) => !linkSeen.has(linkKey(l)) && !!linkSeen.add(linkKey(l)));
    return { text, links };
  } finally {
    await context.close();
  }
}

/** Renders a careers page (robots.txt checked, one retry on failure). */
export async function renderListPage(
  browser: Browser,
  url: string,
  maxPages: number,
): Promise<{ text: string; links: Link[] }> {
  if (!(await isAllowedByRobots(url))) throw new Error(`robots.txt disallows ${url} for JobBot`);
  try {
    return await renderOnce(browser, url, maxPages);
  } catch (err) {
    log(`  render failed (${(err as Error).message}), retrying once`);
    return await renderOnce(browser, url, maxPages);
  }
}
