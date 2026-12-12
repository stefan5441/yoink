# yoink — UI & UX guidelines

The rulebook for every change to `/web`. Read this before touching any UI. When this file and a default (shadcn, Tailwind, your own taste) disagree, this file wins.

## 1. Who it's for and what they do

- **Users:** people looking for an IT job in Slovenia, at a local or international company. Many check every few days. Many are on their phone.
- **The one main task:** scan the newest jobs → narrow them down → open the company's ad. Everything on the page serves this. Nothing competes with it.
- **The feeling:** a fast, calm, trustworthy tool (Linear, GitHub issues), not a marketing site.

## 2. Principles (in priority order)

1. **Scan speed.** Each job card is understood in under a second: category color, title, company, place, work mode.
2. **Content first, chrome quiet.** The job titles are the loudest text on the page. The category badge is the one colored element on a card, so areas can be told apart at a glance; everything else (filters, borders, meta) stays quieter than content.
3. **One way to do each thing.** No duplicate controls, no hidden gestures.
4. **Instant and predictable.** Filters apply immediately, never reset unexpectedly, and survive reload and sharing (URL state).
5. **Honest.** We copy from careers pages; we always say where a job comes from and how fresh our data is.

## 3. Visual system

### Typography

- One font family: **Wix Madefor Text** (Google Fonts, `latin` + `latin-ext`), with a base letter-spacing of 0.01em. No mono in the UI.
- Sizes (px): 12 · 13 · 14 · 16 · 20 · 24. Body text 14. Job title 16. Section titles 20. Page title and stat numbers 24. The home headline (36/48) and the wordmark (18) are the only exceptions, see §4.
- Weights: 400 (text), 500 (job titles, section titles, labels), 600 (page titles, the home headline, home stat numbers). 600 also for the wordmark.
- Numbers (counts, dates) use `tabular-nums`.
- Line height: 1.4 for text, 1.25 for titles.

### Color

- Neutral greys from shadcn's `zinc` scale for everything by default.
- **One accent color** (a calm blue, `--brand`), used only for: focus rings, selected filter checkboxes, links in prose. Never for decoration.
- Text has 3 levels only: primary (titles), secondary (company, meta), muted (dates, counts).
- **Category badges are colored**, one solid color per category (`.category-badge` in `globals.css`, hue from `lib/category-style.ts`). Each category in taxonomy order turns the hue by the golden angle (~137.5°), so neighbouring categories land far apart. Light: `oklch(0.52 0.15 hue)` with white text. Dark: `oklch(0.4 0.09 hue)` with a lightly tinted near-white text. Both pass AA at 12px. An unknown category is grey. Don't add hand-picked colors per category.
- **"Old posting"** (stale) is a muted amber badge.
- Light and dark mode both first-class. Dark mode is not just inverted: backgrounds are near-black (`zinc-950`), not pure black.
- Contrast meets WCAG AA (4.5:1 for text, 3:1 for UI elements) in both modes.

### Depth (surfaces and shadows)

Layered surfaces instead of one flat background. All of it lives in one `html.depth` block in `globals.css`, switched on by the `depth` class on `<html>` (`app/layout.tsx`); components only use its variables.

- **Light:** a faintly grey page (`--background`, between `zinc-50` and `zinc-100`) with white raised surfaces (`--card`): the header, cards, panels and controls.
- **Dark:** shadows barely show, so surfaces step up in lightness instead: page `zinc-950`, cards a step above (`--card`), and a slightly softer `--border`.
- **Shadows, only these:** `--card-shadow` on cards and panels, `--card-shadow-hover` on clickable cards when hovered, `--control-shadow` on the header, filter buttons, outline buttons and small raised badges. Overlays (popover, sheet) keep shadcn's own shadow. Always use the variables with a `none` fallback (`shadow-[var(--card-shadow,none)]`) so dropping the `depth` class brings back the flat look.

### Spacing & shape

- 4px grid. Use only: 4, 8, 12, 16, 24, 32, 48.
- Corner radius: 6px for inputs, badges and buttons; 8px for cards, panels and popovers; 8px max anywhere. No pill shapes except tiny badges and dots.
- Borders: 1px, subtle (`zinc-200` light, `--border` in dark).
- Cards and panels: 24px padding, 24px gap between them.
- Max content width 1120px, centered, set once in the root layout. **Every page uses that full width**, the same as the Jobs page; pages never set their own narrower `max-w-*`.

### Motion

- Only functional motion: hover color, border and shadow (100ms), sheet/collapsible/popover open (150–200ms ease-out).
- No animations on page load, no hover lift/scale/translate, no skeleton shimmer longer than needed.
- Respect `prefers-reduced-motion`.

## 4. Layout

### Page frame

- The header stays at the top and `<main>` is the scroll container below it (the body is `h-dvh`, overflow hidden). Sticky elements inside pages stick to the top of `<main>` (`top-0`), not below a 56px offset.

### Header

- Left: the 32px logo icon (`public/favicon.svg`) and the `yoink` wordmark, together one link home, then nav: Jobs · Companies · About · Contact (14px, 32px apart, 48px after the wordmark). Nav links are muted text (`--muted-foreground`); the current page is foreground text, medium weight. No bar or background.
- The wordmark is 18px, semibold (600), colored like a nav link: muted, foreground on hover and on the home page.
- Right: a muted line "Updated daily · last run: today 05:12" (from the latest successful ScrapeRun), then a GitHub icon link to the repo (ghost icon button, opens in a new tab), then the theme toggle. Below 1024px the line moves to the top of the Jobs page, so the nav never runs out of room.
- **Below 768px** the inline nav and the GitHub icon are hidden; the header is the wordmark, then the theme toggle and a menu button (lucide `Menu`, 44px touch target) on the right. The button is pulled 16px right so its icon sits 16px from the screen edge, mirroring the logo on the left. The menu opens a sheet from the right: "Menu" as its title, the four nav links stacked (44px rows, 16px text, current page foreground and medium weight, the others muted), then "View the code on GitHub ↗" under a border. Tapping a link closes the sheet; Esc and the ✕ close it too.
- 56px tall, `--card` background, a bottom border and `--control-shadow`. No background blur effects.

### Footer

- A thin footer at the end of `<main>`'s scroll area (not fixed), on every page: a top border, 16px vertical padding, 13px muted text. Left: "yoink is a free, open source side project." Right: "View the code on GitHub ↗" (new tab, hover to foreground and underline). The two wrap onto two lines on phones. On short pages it sits at the bottom of the viewport.
- The GitHub mark is the one icon not from lucide (lucide has no brand icons); it's a small inline SVG in `components/github.tsx`.

### Page header

- Every page except home opens with the same header (`PageHeader`): title (24px, weight 600, line-height 1.25, tight tracking), then one line of secondary text (14px). An optional action sits on the right (the company page's "View careers page ↗"). 24px from the header to the content.
- Titles: "Jobs", "Companies", "About yoink", "Contact", and the company name on a company page.

### Home page (`/`)

The way in: what yoink is, live numbers, a few of the newest jobs, and links to Jobs and Companies. The `yoink` wordmark links here and is marked as the current page; the nav has no Home item.

- Sections, 48px apart, top to bottom: intro (headline, one line, "Browse N jobs" + "See all N companies") · numbers panel (open jobs, companies, new this week, last checked; 2×2 below 1024px, 4 across from 1024px; the last-checked value is 16px on phones and wraps its date and time onto two lines on the narrowest screens, with labels pinned to the bottom of each cell) · "New this week" (or "Latest jobs" when nothing is new): the newest 6 job cards in the same grid as `/jobs` (3 on phones) + "See all jobs" · "Jobs by area": a panel with a neutral grey bar per area, each row opens `/jobs?groups=…` · what yoink is / isn't (two panels) · how it works (3 numbered steps) · "A side project, not a business" · Jobs and Companies destination cards.
- **Exceptions, this page only:** the intro is a hero, and its headline uses a display size (36px mobile, 48px desktop, weight 600, tight tracking). Everything else stays on the normal scale and the rest of this file. Copy stays plain: no marketing language.
- Without jobs, the newest jobs and areas are hidden; the rest stays.

### Jobs page (`/jobs`)

- Desktop: the filter bar (see Filters) above the list. The result count is announced to screen readers only; there's no visible count on desktop.
- Under the filter bar: an **active-filters row**: one removable chip per active filter ("Frontend ✕", "Remote ✕") plus "Clear all". Hidden when no filter is active.
- The list: date groups ("Today", "This week", "Older") with small muted section headers, sticky at the top of the scroll area while scrolling their section. Each group is a grid of job cards.

### Job list grid

- 1 column on phones, 2 from 768px, 3 from 1024px. 24px gaps. Cards in a row stretch to the same height.
- The same grid is used on `/jobs`, a company page and the home page.

### Job card (the most important component)

- A card: `--card` background, 1px border, 8px radius, 24px padding, `--card-shadow`. Contents top to bottom, 16px apart:
  - **Top row:** the colored category badge (24px tall, 12px text, weight 500, truncates) on the left; on the right "first seen …" (13px, muted, tabular-nums), with the "old posting" badge under it if stale.
  - **Title:** as published, 16px, weight 500, primary, 2 lines max then ellipsis, with a small external-link icon after it.
  - **Meta list (13px, secondary), one line each, with a 16px muted icon:** company (building), place (map pin; the cities, or "Slovenia"), work mode (briefcase on-site, laptop hybrid, house remote; left out when unspecified). Each line truncates.
  - **Summary:** ours, 13px, muted, 2 lines max, pushed to the bottom of the card.
- The **whole card is one link** to the company's ad, opening in a new tab (`target="_blank" rel="noopener noreferrer"`).
- Hover: the border darkens to `--input` and the shadow grows to `--card-shadow-hover` (in dark, the background steps to `--card-hover`). No movement. Focus: visible accent focus ring around the card.
- **Visited jobs** (`:visited`) show the text in secondary color, so users see what they already opened.
- Show text exactly as stored: titles as published (including ALL CAPS), location as stored, summary always shown.

### Filters (desktop)

- A row of dropdown buttons above the list: **Area** (the group) · **Category** · **Seniority** · **Work mode** · **City**. Buttons are 32px tall, `--card` background, `--control-shadow`; an active one shows its count in primary text ("Seniority · 2").
- Each opens a popover (256px wide) with a search field on top, then checkbox options with the count on the right (muted, tabular-nums). Count = jobs matching if this option were added. The search resets when the popover closes.
- Options with 0 matches are shown disabled (muted), not hidden, so the list doesn't jump.
- Every filter starts with nothing selected, which means all jobs. **Category** lists only categories from the selected areas (all, when none is selected).
- Filters apply instantly on click. No "Apply" button on desktop. State lives in the URL; back/forward works. While the new list loads, the filter controls dim.
- Changing filters keeps the user near the top of the list, never at a random scroll position.

### Mobile (< 768px)

- The header nav is a menu button with a sheet (see Header).
- No filter bar. A sticky bar at the top of the scroll area: "Filters" button (with active count, e.g. "Filters · 3") and the result count.
- Filters open in a **bottom sheet** with the same five filters as sections (Area and Category open; Seniority, Work mode and City collapsible, opening when one of their filters is active), and a sticky footer button: **"Show 23 jobs"** (live count) + "Clear all".
- Job cards: the same card in one column. Touch targets at least 44px tall.
- No horizontal scrolling, ever.

### Companies page (`/companies`)

- One panel (`--card`, border, 8px radius, `--card-shadow`) holding a divided list, one row per company. Sorted by open jobs (most first).
- Desktop columns: company name (with "N new this week" under it in 13px muted, when there are any) · open jobs count · last checked · "Careers page ↗". Rows are all the same height.
- Phones: the name, then "12 jobs · 3 new · checked today", with "Careers page ↗" on the right.
- The whole row links to the company page and gets the card hover background; the careers link and the stale tooltip sit above it and stay separately clickable.
- Companies with a stale check are muted, with a tooltip explaining why.

### Company page (`/companies/[slug]`)

- "← All companies", then the page header: company name, "N open jobs · last checked", and "View careers page ↗" on the right.
- Then the same job grid as `/jobs`, without the company line on the cards.

### About page (`/about`)

- A plain document, no panels: the page header, then sections, each a title (16px, weight 500) over its text, with a top border and 24px vertical padding. Body 14px secondary, relaxed line height, bulleted lists, text capped at 65 characters a line.
- From 1024px the sections run in two columns (48px apart): what yoink is · isn't · what is stored · removing a company on the left; how it works · the bot on the right. One column below that, in the same order.

### Contact page (`/contact`)

- The page header, then the form in a card (2/3 width from 1024px) next to a "What happens next" panel (1/3); one column below 1024px, form first.
- The "What happens next" panel follows the selected topic: removal is confirmed by work email and the jobs are hidden within 48 hours; a suggestion is checked and added after the next daily run; a problem is looked into (a link helps); feedback and anything else are read. Every topic ends with the line on where messages are kept (Netlify Forms).
- A native "What's this about?" `<select>` on top decides which fields show. Values typed carry over when the topic changes.
- Labels above fields, 14px weight 500; optional fields say "(optional)", no asterisks. Hints 13px muted under the field. The free-mail warning on the work email is 13px amber text with an icon, and doesn't block sending.
- Inputs and selects: native elements, 6px radius, `--input` border, brand focus ring; 44px tall with 16px text on phones (no iOS zoom), 36px and 14px from 768px. Name and role sit side by side from 768px.
- Validation is the browser's own (`required`, `type="email"`, `type="url"`); invalid fields get a destructive border after interaction. URL fields add `https://` when it's missing.
- Sending: the button reads "Sending…" and is disabled. Success replaces the form with "Thanks, it's sent." and a line on what happens next, plus "Send another". Failure: one calm line ("Couldn't send it. Try again in a minute.") and the typed values stay.

## 5. States (every list needs all of these)

- **Empty because of filters:** "No jobs match these filters." + the active-filter chips + a "Clear all filters" button.
- **Empty company:** "No open jobs at {company} right now." + link to their careers page.
- **Loading:** skeleton cards in the same grid and the same height as real cards (no layout shift). No spinners in the list.
- **Error:** one calm line ("Couldn't load jobs. Try again in a minute.") + retry button. Never a stack trace.
- **Long content:** titles and summaries stop at 2 lines with an ellipsis; company, place and category truncate on one line and never push "first seen" out of the card.

## 6. Accessibility (non-negotiable)

- Semantic HTML: the job list is a `<ul>`, each job an `<li>` with one `<a>`. Filters are real `<input type="checkbox">` with `<label>`, grouped in `<fieldset>` with a `<legend>`.
- Full keyboard use: Tab through filters and cards, Enter opens a job, Esc closes the popover and the sheet. Visible focus everywhere.
- The result count updates are announced (`aria-live="polite"`).
- Icons have accessible names or are `aria-hidden` next to text.
- Works at 200% zoom.

## 7. Performance

- The jobs page is server-rendered and cached (already the case). Filtering must not cause a full-page flash.
- No client-side libraries beyond what shadcn needs. No images except tiny inline SVG icons (lucide).
- Lighthouse: performance and accessibility ≥ 95 on mobile.

## 8. Copy & tone

- Plain, short, lowercase-friendly UI copy. "first seen 2 days ago", "Clear all", "Show 23 jobs".
- No marketing language ("Discover your dream career!"). The About page is short: what yoink is, what it isn't, how it works, what's stored, the bot.
- English UI. Job content stays exactly as published.

## 9. Never do

- No card inside a card. No padding beyond 24px on cards.
- No shadows other than the depth variables (§3) and overlays. No hover lift or scale.
- No gradients. No glassmorphism, glows or background blobs.
- No colors on badges other than the category color and the stale amber. No emoji in the UI.
- No hero section (except the home page intro, see §4), no illustrations, no stock photos, no company logos.
- No infinite scroll (the list is small; show all, grouped by date).
- No modals for job details: the company's own ad is the detail page.
- No changing stored text (titles, summaries, locations) for display.

## 10. How to work on the UI

1. Read this file and the relevant page's current code.
2. Plan, and list any place where you'd deviate from this file and why.
3. Implement in small commits.
4. Check with Playwright screenshots at 1440px and 390px, in light and dark, including: default list, active filters, empty state, mobile filter sheet open, mobile menu sheet open. Compare against this file and fix differences before reporting.
5. Report what changed and anything you couldn't follow.
