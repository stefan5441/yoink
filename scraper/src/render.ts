// Renders a careers list page the way a visitor sees it: accepts or removes the
// cookie banner, selects the "All" tab or walks department/city tabs, expands
// the list (Load more / Show all, next page, ?page=N links, scroll) up to
// maxPages pages or batches until nothing new appears, and collects the main
// content text plus links of the page and of any embedded job-board iframes.
// Pages are collected as they load and combined at the end.

import type { Browser, Frame, Page } from "playwright";
import robotsParser from "robots-parser";
import { USER_AGENT, log, type Pagination } from "./config.js";
import type { Link } from "./list-fixture.js";

export const NAV_TIMEOUT_MS = 45_000;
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
  // ?page=N style links (or /page/N/): a same-path link to the current page + 1.
  const pageParams = ["page", "p", "paged", "pg", "stran", "strana"];
  const here = new URL(location.href);
  const pageOf = (u) => {
    for (const k of pageParams) {
      const v = u.searchParams.get(k);
      if (v && /^\d+$/.test(v)) return [k, Number(v)];
    }
    const m = u.pathname.match(/\/page\/(\d+)\/?$/);
    return m ? ["/page/", Number(m[1])] : null;
  };
  const basePath = (u) => u.pathname.replace(/\/page\/\d+\/?$/, "/").replace(/\/+$/, "");
  const cur = pageOf(here);
  const curN = cur ? cur[1] : 1;
  for (const a of document.querySelectorAll("a[href]")) {
    let u;
    try { u = new URL(a.href); } catch { continue; }
    if (u.origin !== here.origin || basePath(u) !== basePath(here)) continue;
    const p = pageOf(u);
    if (!p || p[1] !== curN + 1 || (cur && cur[0] !== p[0])) continue;
    if (usable(a)) return pick(a);
  }
  return null;
})()`;

const CLICK_MARKED_NEXT = `(() => { const el = document.querySelector("[data-yoink-next]"); if (!el) return false; el.click(); return true; })()`;

// Per-company nextSelector: marks the first usable match like FIND_NEXT_PAGE does.
const findBySelector = (selector: string) => String.raw`((sel) => {
  for (const old of document.querySelectorAll("[data-yoink-next]")) old.removeAttribute("data-yoink-next");
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    el.setAttribute("data-yoink-next", "1");
    const href = el.tagName === "A" && /^https?:/i.test(el.href) && el.href.split("#")[0] !== location.href.split("#")[0] ? el.href : null;
    return { label: (el.innerText || sel).replace(/\s+/g, " ").trim().slice(0, 50), href };
  }
  return null;
})(${JSON.stringify(selector)})`;

// Department or city tabs: the first [role=tablist] in the content with 2+
// visible tabs. Marks each tab with data-yoink-tab=<index> and returns their
// labels, hrefs and the index of an "All" tab (-1 if none).
const FIND_TABS = String.raw`(() => {
  for (const old of document.querySelectorAll("[data-yoink-tab]")) old.removeAttribute("data-yoink-tab");
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const allRe = /^(all|all jobs|all positions|all openings|all roles|all departments|all teams|all locations|all cities|vse|vsa|vsi|vse pozicije|vsa delovna mesta|vsa prosta delovna mesta|vse lokacije|vsi oddelki)(\s*\(\d+\))?$/i;
  for (const list of document.querySelectorAll("[role=tablist]")) {
    if (list.closest("nav, header, footer, [role=navigation]")) continue;
    const tabs = [...list.querySelectorAll("[role=tab]")].filter(visible);
    if (tabs.length < 2) continue;
    return {
      tabs: tabs.map((t, i) => {
        t.setAttribute("data-yoink-tab", String(i));
        const href = t.tagName === "A" && /^https?:/i.test(t.href) && t.href.split("#")[0] !== location.href.split("#")[0] ? t.href : null;
        return { label: (t.innerText || t.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim(), href };
      }),
      all: tabs.findIndex((t) => allRe.test((t.innerText || "").replace(/\s+/g, " ").trim())),
    };
  }
  return null;
})()`;

const clickTab = (i: number) =>
  `(() => { const el = document.querySelector('[data-yoink-tab="${i}"]'); if (!el) return false; el.click(); return true; })()`;

const SCROLL_TO_BOTTOM = `window.scrollTo(0, document.body.scrollHeight)`;

// Main content text and links, without nav, header and footer. Doesn't change
// the DOM for good: chrome is hidden only while innerText is read, so the next
// expansion round still has its pagination controls.
const EXTRACT_CONTENT = String.raw`(() => {
  // Pages can have several main elements, some hidden (e.g. a search overlay): use the
  // rendered one with the most text. A hidden element's innerText is its raw textContent.
  const mains = [...document.querySelectorAll("main, [role=main]")]
    .filter((m) => m.getClientRects().length > 0)
    .map((m) => ({ el: m, len: m.innerText.trim().length }))
    .sort((a, b) => b.len - a.len);
  const root = mains.length && mains[0].len > 200 ? mains[0].el : document.body;
  const chrome = [...root.querySelectorAll("nav, [role=navigation], [role=banner], [role=contentinfo], header, footer")]
    .filter((el) => {
      const tag = el.tagName.toLowerCase();
      const parent = el.parentElement;
      // header/footer inside an article, section or list item can be part of a job card.
      if (tag === "header" || tag === "footer") return !(parent && parent.closest("article, section, li"));
      // As in ARIA, a banner/contentinfo role inside main, article, section or aside isn't
      // page chrome. Some sites put role=contentinfo on every content section.
      const role = el.getAttribute("role");
      if (role === "banner" || role === "contentinfo") return !(parent && parent.closest("main, [role=main], article, section, aside"));
      return true;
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

export type Snapshot = { url: string; text: string; links: Link[] };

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

export async function settle(page: Page) {
  await page.waitForTimeout(600);
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
  await page.waitForTimeout(400);
}

/** How long after a cookie click a reload of the page (e.g. OneTrust's) is waited for. */
const COOKIE_RELOAD_WINDOW_MS = 2_000;

export async function handleCookies(page: Page) {
  // Some consent managers reload the page on accept. settle() alone would then
  // return at once (the old document already reached its load states) and the
  // new one would be read while still empty.
  const reloaded = page
    .waitForEvent("framenavigated", { predicate: (f) => f === page.mainFrame(), timeout: COOKIE_RELOAD_WINDOW_MS })
    .then(
      () => true,
      () => false,
    );
  const accepted = await inFrames<string | null>(page, ACCEPT_COOKIES, (r) => r !== null);
  if (accepted) {
    log(`  cookie banner: clicked "${accepted.result}"`);
    await settle(page);
    if (await reloaded) {
      log(`  page reloaded after accepting cookies, waiting for it`);
      await page.waitForLoadState("load").catch(() => {});
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => {});
      await settle(page);
    }
  }
  const removed = await page.evaluate<number>(REMOVE_OVERLAYS).catch(() => 0);
  if (removed) log(`  removed ${removed} cookie/consent element(s)`);
}

export async function snapshot(page: Page): Promise<Snapshot> {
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
type Found = { label: string; href: string | null };

/** Clicks a control marked with data-yoink-next, after checking its link (same host, robots.txt). */
async function clickMarked(found: { frame: Frame; result: Found | null }): Promise<Action | null> {
  const { label, href } = found.result!;
  if (href && new URL(href).host !== new URL(found.frame.url()).host) {
    log(`  not following next-page link to another host: ${href}`);
  } else if (href && !(await isAllowedByRobots(href))) {
    log(`  robots.txt disallows next page ${href}`);
  } else if (await found.frame.evaluate<boolean>(CLICK_MARKED_NEXT).catch(() => false)) {
    return { kind: "next", label: href ?? label };
  }
  return null;
}

async function expandOnce(page: Page, nextSelector: string | undefined): Promise<Action> {
  if (nextSelector) {
    const found = await inFrames<Found | null>(page, findBySelector(nextSelector), (r) => r !== null);
    const action = found && (await clickMarked(found));
    if (action) return action;
  } else {
    const more = await inFrames<string | null>(page, CLICK_LOAD_MORE, (r) => r !== null);
    if (more) return { kind: "more", label: more.result! };
    const next = await inFrames<Found | null>(page, FIND_NEXT_PAGE, (r) => r !== null);
    const action = next && (await clickMarked(next));
    if (action) return action;
  }
  await page.evaluate(SCROLL_TO_BOTTOM).catch(() => {});
  return { kind: "scroll", label: "scroll" };
}

type Section = Snapshot & { label?: string };

/**
 * Collects pages and batches as they load and combines them at the end, since
 * some pagination replaces the list. Shared by the whole render, so maxPages
 * and the seen-links check span tabs too.
 */
class Collector {
  sections: Section[] = [];
  seen = new Set<string>();
  constructor(public pagesLeft: number) {}

  newLinks(snap: Snapshot) {
    return snap.links.filter((l) => !this.seen.has(l.url)).length;
  }
  add(snap: Snapshot, label?: string) {
    this.sections.push({ ...snap, label });
    for (const l of snap.links) this.seen.add(l.url);
  }
  /** Replaces the last section when a round only appended to it (Load more, scroll). */
  replaceLast(snap: Snapshot) {
    const last = this.sections[this.sections.length - 1];
    this.sections[this.sections.length - 1] = { ...snap, label: last.label };
    for (const l of snap.links) this.seen.add(l.url);
  }
  combined(): { text: string; links: Link[] } {
    const text = this.sections
      .map((s, i) => {
        const marker = s.label ? `--- ${s.label} ---` : i === 0 ? "" : `--- page ${i + 1}: ${s.url} ---`;
        return marker ? `${marker}\n${s.text}` : s.text;
      })
      .join("\n\n");
    const linkSeen = new Set<string>();
    const links = this.sections
      .flatMap((s) => s.links)
      .filter((l) => !linkSeen.has(linkKey(l)) && !!linkSeen.add(linkKey(l)));
    return { text, links };
  }
}

/**
 * Takes the current state as one page, then expands it (Load more, next page,
 * scroll) while pages are left and each round adds something new.
 */
async function collectExpanding(page: Page, c: Collector, nextSelector: string | undefined, label?: string) {
  if (c.pagesLeft <= 0) return;
  let current = await snapshot(page);
  if (label && c.newLinks(current) === 0 && c.sections.some((s) => s.text === current.text)) {
    log(`  ${label}: nothing new`);
    return;
  }
  c.add(current, label);
  c.pagesLeft--;
  while (c.pagesLeft > 0) {
    const action = await expandOnce(page, nextSelector);
    await settle(page);
    if (action.kind === "next") await handleCookies(page);
    const next = await snapshot(page);
    const newLinks = c.newLinks(next);
    const grew = newLinks > 0 || next.text.length > current.text.length + 20;
    if (!grew || (action.kind === "next" && newLinks === 0)) {
      if (action.kind !== "scroll") log(`  "${action.label}" added nothing, stopping`);
      return;
    }
    log(`  ${action.kind} "${action.label}" (+${newLinks} links)`);
    const nextUrls = new Set(next.links.map((l) => l.url));
    if (current.links.every((l) => nextUrls.has(l.url))) c.replaceLast(next);
    else c.add(next);
    c.pagesLeft--;
    current = next;
  }
  log(`  stopped at maxPages; the list may be longer`);
}

/** Override urlParam: loads ?<param>=2, 3, ... directly until a page adds no new links. */
async function collectByUrlParam(page: Page, url: string, param: string, c: Collector) {
  await collectExpanding(page, c, undefined);
  for (let n = 2; c.pagesLeft > 0; n++) {
    const u = new URL(url);
    u.searchParams.set(param, String(n));
    if (!(await isAllowedByRobots(u.href))) {
      log(`  robots.txt disallows ${u.href}`);
      return;
    }
    const res = await page.goto(u.href, { waitUntil: "domcontentloaded", timeout: NAV_TIMEOUT_MS });
    if (res && res.status() >= 400) {
      log(`  ${u.href}: HTTP ${res.status()}, stopping`);
      return;
    }
    await settle(page);
    const snap = await snapshot(page);
    const newLinks = c.newLinks(snap);
    if (newLinks === 0) {
      log(`  ${param}=${n} added nothing, stopping`);
      return;
    }
    log(`  ${param}=${n} (+${newLinks} links)`);
    c.add(snap);
    c.pagesLeft--;
  }
  log(`  stopped at maxPages; the list may be longer`);
}

/**
 * Department or city tabs: select "All" if there is one, otherwise click each
 * tab and collect it. Returns false when the page has no tabs.
 */
async function collectTabs(page: Page, c: Collector, nextSelector: string | undefined): Promise<boolean> {
  const found = await inFrames<{ tabs: Found[]; all: number } | null>(page, FIND_TABS, (r) => r !== null);
  if (!found) return false;
  const { tabs, all } = found.result!;
  const indexes = all >= 0 ? [all] : tabs.map((_, i) => i);
  log(all >= 0 ? `  tabs: selecting "${tabs[all].label}"` : `  tabs: collecting ${tabs.length} tabs one by one`);
  for (const i of indexes) {
    if (c.pagesLeft <= 0) break;
    const tab = tabs[i];
    if (tab.href && !(await isAllowedByRobots(tab.href))) {
      log(`  robots.txt disallows tab ${tab.href}`);
      continue;
    }
    // A tab may have navigated the page or re-rendered the tab list: mark the tabs again.
    let frame = found.frame;
    let clicked = await frame.evaluate<boolean>(clickTab(i)).catch(() => false);
    if (!clicked) {
      const again = await inFrames<{ tabs: Found[]; all: number } | null>(page, FIND_TABS, (r) => r !== null);
      if (again) {
        frame = again.frame;
        clicked = await frame.evaluate<boolean>(clickTab(i)).catch(() => false);
      }
    }
    if (!clicked) {
      log(`  tab "${tab.label}" not found any more, skipping`);
      continue;
    }
    await settle(page);
    await collectExpanding(page, c, nextSelector, all >= 0 ? undefined : `tab: ${tab.label}`);
  }
  return true;
}

async function renderOnce(browser: Browser, url: string, opts: RenderOptions, keepOpen: boolean): Promise<OpenListPage> {
  const context = await browser.newContext({
    userAgent: USER_AGENT,
    viewport: { width: 1366, height: 900 },
  });
  let keep = false;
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

    const c = new Collector(opts.maxPages);
    const { nextSelector, urlParam } = opts.pagination;
    if (urlParam) await collectByUrlParam(page, url, urlParam, c);
    else if (!(await collectTabs(page, c, nextSelector))) await collectExpanding(page, c, nextSelector);
    keep = keepOpen;
    return { ...c.combined(), page, close: () => context.close() };
  } finally {
    if (!keep) await context.close();
  }
}

export type RenderOptions = { maxPages: number; pagination: Pagination };

/** A rendered list page whose browser context is still open (see keepOpen). */
export type OpenListPage = { text: string; links: Link[]; page: Page; close: () => Promise<void> };

/** Renders a careers page (robots.txt checked, one retry on failure). */
export async function renderListPage(browser: Browser, url: string, opts: RenderOptions): Promise<{ text: string; links: Link[] }>;
/**
 * keepOpen: leaves the rendered page open so the detail stage can read
 * same-page job sections without another request. The caller must close() it.
 */
export async function renderListPage(
  browser: Browser,
  url: string,
  opts: RenderOptions & { keepOpen: true },
): Promise<OpenListPage>;
export async function renderListPage(
  browser: Browser,
  url: string,
  opts: RenderOptions & { keepOpen?: boolean },
): Promise<{ text: string; links: Link[] } | OpenListPage> {
  if (!(await isAllowedByRobots(url))) throw new Error(`robots.txt disallows ${url} for JobBot`);
  const keepOpen = opts.keepOpen ?? false;
  let rendered: OpenListPage;
  try {
    rendered = await renderOnce(browser, url, opts, keepOpen);
  } catch (err) {
    log(`  render failed (${(err as Error).message}), retrying once`);
    rendered = await renderOnce(browser, url, opts, keepOpen);
  }
  if (keepOpen) return rendered;
  return { text: rendered.text, links: rendered.links };
}
