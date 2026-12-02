// List stage: find the own URL of jobs whose card opens the ad by script (a
// clickable card or "More" button without a link), so the LLM could only give
// the careers page as their URL. Each such job's control is clicked on the
// rendered list page and the URL the browser tries to open is recorded. While
// clicking, no request reaches the network (navigations get a local 204,
// everything else is aborted) and history.pushState/replaceState are stubbed,
// so nothing is loaded and the page stays where it is.

import type { BrowserContext, Frame, Page, Route } from "playwright";
import { log } from "./config.js";
import { normalizeUrl } from "./fingerprint.js";
import type { ListedJob } from "./list-validate.js";
import { resolveJobUrl } from "./taxonomy.js";

/** Most clicks spent on one company's list page. */
export const MAX_CLICKS = 30;
/** How long to wait after a click for a navigation attempt. */
const CAPTURE_WAIT_MS = 2_000;

// ---------- pure ----------

/** Indexes of the jobs without a link of their own: their URL is the careers page itself. */
export function jobsWithoutOwnUrl(jobs: readonly ListedJob[], careersUrl: string): number[] {
  const careers = normalizeUrl(careersUrl);
  return jobs.flatMap((j, i) => (normalizeUrl(j.url) === careers ? [i] : []));
}

/**
 * Applies the clicked URLs (job index → URL the click tried to open). A URL is
 * kept only when it is on the careers site or a host the page links to (as for
 * LLM-found URLs), isn't the careers page itself, and no other clicked job got
 * the same URL (that would be a shared page, e.g. a generic apply form).
 * Other jobs keep their URL.
 */
export function applyClickedUrls(
  jobs: readonly ListedJob[],
  clicked: ReadonlyMap<number, string>,
  careersUrl: string,
  pageLinks: readonly string[],
): { jobs: ListedJob[]; warnings: string[] } {
  const warnings: string[] = [];
  const careers = normalizeUrl(careersUrl);
  const accepted = new Map<number, string>();
  for (const [i, raw] of clicked) {
    const resolved = resolveJobUrl(raw, pageLinks, careersUrl);
    if (resolved.warning) warnings.push(`${jobs[i].title}: click ${resolved.warning}`);
    else if (normalizeUrl(resolved.url) !== careers) accepted.set(i, resolved.url);
  }
  const counts = new Map<string, number>();
  for (const url of accepted.values()) counts.set(normalizeUrl(url), (counts.get(normalizeUrl(url)) ?? 0) + 1);
  const out = jobs.map((j) => ({ ...j }));
  for (const [i, url] of accepted) {
    if (counts.get(normalizeUrl(url))! > 1) {
      warnings.push(`${jobs[i].title}: click opened ${url}, shared with another job; keeping the careers page`);
      continue;
    }
    out[i].url = url;
  }
  return { jobs: out, warnings };
}

// ---------- browser side ----------

// Marks the clickable controls of the card holding `title` with
// data-yoink-click="0", "1" (best first) and returns how many. The card is the
// largest ancestor of the title that holds no other job's title and not much
// more text. Candidates: the card's clickable elements (button, role=button or
// link, onclick, link without href, or where cursor: pointer starts) that
// contain the title or come after it, closest to the title first; then the
// title itself.
const MARK_JOB_CONTROLS = String.raw`(({ title, others }) => {
  for (const el of document.querySelectorAll("[data-yoink-click]")) el.removeAttribute("data-yoink-click");
  const norm = (s) => (s || "").replace(/\s+/g, " ").trim().toLowerCase();
  const t = norm(title);
  if (!t) return 0;
  const shown = (el) => el.getClientRects().length > 0;
  const all = [...document.body.querySelectorAll("*")].filter(shown);
  // Document order puts descendants after ancestors: the last exact match is the deepest.
  let titleEl = all.filter((e) => norm(e.innerText) === t).pop();
  if (!titleEl) {
    titleEl = all
      .filter((e) => norm(e.innerText).includes(t))
      .sort((a, b) => a.innerText.length - b.innerText.length)[0];
  }
  if (!titleEl) return 0;
  const otherTitles = others.map(norm).filter((o) => o && o !== t && !t.includes(o));
  const holdsOther = (el) => { const x = norm(el.innerText); return otherTitles.some((o) => x.includes(o)); };
  let card = titleEl;
  while (
    card.parentElement && card.parentElement !== document.body &&
    !holdsOther(card.parentElement) &&
    card.parentElement.innerText.length <= Math.max(1000, 3 * titleEl.innerText.length)
  ) card = card.parentElement;

  const pointer = (el) => getComputedStyle(el).cursor === "pointer";
  const clickable = (el) =>
    el.matches("button, [role=button], [role=link], [onclick], a:not([href])") ||
    (pointer(el) && !(el !== card && el.parentElement && pointer(el.parentElement)));
  // Steps from el up to the closest ancestor holding the title, plus from the title up to it.
  const distance = (el) => {
    let up = 0, a = el;
    while (!a.contains(titleEl)) { a = a.parentElement; up++; }
    let down = 0;
    for (let b = titleEl; b !== a; b = b.parentElement) down++;
    return up + down;
  };
  const afterTitle = (el) =>
    el.contains(titleEl) || titleEl.contains(el) || (titleEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  const candidates = [card, ...card.querySelectorAll("*")]
    .filter((el) => shown(el) && !el.matches("a[href]:not([href^='#']), a[href] *") && clickable(el) && afterTitle(el))
    .map((el) => ({ el, d: distance(el) }))
    .sort((a, b) => a.d - b.d)
    .map((c) => c.el);
  const picks = [];
  for (const el of [...candidates, titleEl]) if (!picks.includes(el)) picks.push(el);
  picks.slice(0, 2).forEach((el, i) => el.setAttribute("data-yoink-click", String(i)));
  return Math.min(picks.length, 2);
})`;

// pushState/replaceState record the URL instead of changing it (client-side routers).
const STUB_HISTORY = String.raw`(() => {
  if (window.__yoinkHistory) return;
  window.__yoinkHistory = { push: history.pushState, replace: history.replaceState };
  window.__yoinkNav = null;
  const record = (url) => { if (url != null) window.__yoinkNav = new URL(String(url), location.href).href; };
  history.pushState = function (state, unused, url) { record(url); };
  history.replaceState = function (state, unused, url) { record(url); };
})()`;

const TAKE_HISTORY_URL = `(() => { const u = window.__yoinkNav ?? null; window.__yoinkNav = null; return u; })()`;

const RESTORE = String.raw`(() => {
  for (const el of document.querySelectorAll("[data-yoink-click]")) el.removeAttribute("data-yoink-click");
  const h = window.__yoinkHistory;
  if (!h) return;
  history.pushState = h.push;
  history.replaceState = h.replace;
  delete window.__yoinkHistory;
  delete window.__yoinkNav;
})()`;

const frames = (page: Page) => page.frames().filter((f) => f === page.mainFrame() || /^https?:/.test(f.url()));

/**
 * Clicks the controls of jobs without their own URL (at most MAX_CLICKS) and
 * returns the jobs with the URLs found. Jobs whose click opened nothing keep
 * the careers page.
 */
export async function findClickUrls(
  page: Page,
  careersUrl: string,
  jobs: readonly ListedJob[],
  pageLinks: readonly string[],
): Promise<{ jobs: ListedJob[]; warnings: string[] }> {
  const targets = jobsWithoutOwnUrl(jobs, careersUrl);
  if (!targets.length) return { jobs: [...jobs], warnings: [] };

  const context: BrowserContext = page.context();
  let navigation: string | null = null;
  // Nothing reaches the network. A navigation is answered with 204 No Content,
  // on which browsers stay on the current document (an aborted navigation
  // would replace the page with an error page).
  const blockAll = async (route: Route) => {
    const req = route.request();
    if (req.isNavigationRequest()) {
      if (req.frame().parentFrame() === null && /^https?:/.test(req.url())) navigation ??= req.url();
      await route.fulfill({ status: 204 }).catch(() => {});
    } else {
      await route.abort().catch(() => {});
    }
  };
  const onPopup = (popup: Page) => {
    if (popup === page) return;
    if (/^https?:/.test(popup.url())) navigation ??= popup.url();
    popup.close().catch(() => {});
  };

  const clicked = new Map<number, string>();
  const titles = jobs.map((j) => j.title);
  let clicks = 0;
  await context.route("**/*", blockAll);
  context.on("page", onPopup);
  try {
    for (const f of frames(page)) await f.evaluate(STUB_HISTORY).catch(() => {});
    for (const i of targets) {
      if (clicks >= MAX_CLICKS) {
        log(`  click limit (${MAX_CLICKS}) reached; the remaining jobs keep the careers page`);
        break;
      }
      let frame: Frame | null = null;
      let marked = 0;
      for (const f of frames(page)) {
        marked = await f.evaluate<number>(`(${MARK_JOB_CONTROLS})(${JSON.stringify({ title: jobs[i].title, others: titles })})`).catch(() => 0);
        if (marked) {
          frame = f;
          break;
        }
      }
      if (!frame) {
        log(`  click: "${jobs[i].title}" not found on the page`);
        continue;
      }
      for (let k = 0; k < marked && clicks < MAX_CLICKS && !clicked.has(i); k++) {
        navigation = null;
        await frame.evaluate(TAKE_HISTORY_URL).catch(() => null);
        clicks++;
        try {
          await frame.locator(`[data-yoink-click="${k}"]`).click({ timeout: 3_000 });
        } catch {
          continue;
        }
        const until = Date.now() + CAPTURE_WAIT_MS;
        while (Date.now() < until) {
          const url = navigation ?? (await frame.evaluate<string | null>(TAKE_HISTORY_URL).catch(() => null));
          if (url) {
            clicked.set(i, url);
            break;
          }
          await page.waitForTimeout(100);
        }
      }
      log(`  click: "${jobs[i].title}" → ${clicked.get(i) ?? "nothing opened"}`);
    }
  } finally {
    context.off("page", onPopup);
    await context.unroute("**/*", blockAll).catch(() => {});
    for (const f of frames(page)) await f.evaluate(RESTORE).catch(() => {});
  }
  log(`  clicks used: ${clicks}/${MAX_CLICKS}`);
  return applyClickedUrls(jobs, clicked, careersUrl, pageLinks);
}
