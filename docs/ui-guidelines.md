# yoink — UI & UX guidelines

The rulebook for every change to `/web`. Read this before touching any UI. When this file and a default (shadcn, Tailwind, your own taste) disagree, this file wins.

## 1. Who it's for and what they do

- **Users:** people looking for IT and design jobs in Slovenia. Many check every few days. Many are on their phone.
- **The one main task:** scan the newest jobs → narrow them down → open the company's ad. Everything on the page serves this. Nothing competes with it.
- **The feeling:** a fast, calm, trustworthy list. Like a well-made tool (Linear, GitHub issues), not a marketing site.

## 2. Principles (in priority order)

1. **Scan speed.** A user should take in 12+ jobs per laptop screen and understand each in under a second.
2. **Content first, chrome quiet.** The job titles are the loudest thing on the page. UI elements (filters, badges, borders) are visually quieter than content.
3. **One way to do each thing.** No duplicate controls, no hidden gestures.
4. **Instant and predictable.** Filters apply immediately, never reset unexpectedly, and survive reload and sharing (URL state).
5. **Honest.** We copy from careers pages; we always say where a job comes from and how fresh our data is.

## 3. Visual system

### Typography

- One font family: **Geist Sans** (Next.js default). **Geist Mono** only for nothing — no mono in the UI.
- Sizes (px): 12 · 13 · 14 · 16 · 20 · 24. Body text 14. Job title 15–16. Page title 20–24.
- Weights: 400 (text), 500 (job titles, labels), 600 (page title only). Never 700+.
- Numbers (counts, dates) use `tabular-nums`.
- Line height: 1.4 for text, 1.25 for titles.

### Color

- Neutral greys from shadcn's `zinc` scale for everything by default.
- **One accent color** (a calm blue), used only for: focus rings, selected filter checkboxes, links in prose. Never for decoration.
- Text has 3 levels only: primary (titles), secondary (company, meta), muted (dates, counts).
- Category badges are **neutral** (grey outline, secondary text). No rainbow of category colors.
- The only colored badge is **"old posting"** (stale): muted amber.
- Light and dark mode both first-class. Dark mode is not just inverted: backgrounds are near-black (`zinc-950`), not pure black.
- Contrast meets WCAG AA (4.5:1 for text, 3:1 for UI elements) in both modes.

### Spacing & shape

- 4px grid. Use only: 4, 8, 12, 16, 24, 32, 48.
- Corner radius: 6px for inputs/badges/buttons, 8px max anywhere. No pill shapes except tiny badges.
- Borders: 1px, subtle (`zinc-200` light / `zinc-800` dark). **No shadows** except on overlays (sheet, popover).
- Max content width ~1120px, centered. Sidebar 232px.

### Motion

- Only functional motion: hover background (100ms), sheet/collapsible open (150–200ms ease-out).
- No animations on page load, no hover lift/scale, no skeleton shimmer longer than needed.
- Respect `prefers-reduced-motion`.

## 4. Layout

### Header

- Left: `yoink` wordmark, then nav: Jobs · Companies · About.
- Right: a muted line "Updated daily · last run: today 05:12" (from the latest successful ScrapeRun), then the theme toggle.
- Header is sticky, 56px tall, with a bottom border. No background blur effects.

### Jobs page (`/`)

- Desktop: sidebar (filters) left, list right. Sidebar is sticky and scrolls independently if taller than the screen.
- Above the list: the result count ("58 jobs in Slovenia") and an **active-filters row**: one removable chip per active filter ("Frontend ✕", "Remote ✕") plus "Clear all". Hidden when no filter is active.
- Date groups ("Today", "This week", "Older") are small muted section headers, sticky under the site header while scrolling their section.

### Job row (the most important component)

- A row, not a card: full width, separated by a 1px border, ~64–76px tall on desktop.
- **Line 1:** job title (as published, 15–16px, weight 500, primary). The title is the link.
- **Line 2 (13–14px, secondary):** company · location · work mode · category badge.
- **Line 3 (13px, muted, one line, truncated with ellipsis):** our summary.
- **Right side, top-aligned:** "first seen …" (13px, muted, tabular-nums), and the "old posting" badge if stale.
- The **whole row is clickable** (one link covering the row), opens the company's ad in a new tab (`target="_blank" rel="noopener noreferrer"`), with a small external-link icon after the title.
- Hover: subtle background (`zinc-50` / `zinc-900`). Focus: visible accent focus ring on the row.
- **Visited jobs** (`:visited`) show the title in secondary color, so users see what they already opened.
- Show text exactly as stored: titles as published (including ALL CAPS), location as stored, summary always shown.

### Filters (sidebar)

- Sections, each with a small uppercase muted label: **Show** (groups) · **Category** · **Seniority** · **Work mode** · **City**.
- **Show** and **Category** open by default. **Seniority**, **Work mode** and **City** are collapsible, closed by default, and open automatically when one of their filters is active. A collapsed section shows how many of its filters are active ("Seniority · 2").
- Each option: checkbox, label, count on the right (muted, tabular-nums). Count = jobs matching if this option were added.
- Options with 0 matches are shown disabled (muted), not hidden, so the list doesn't jump.
- **Category** lists only categories from the enabled groups.
- Filters apply instantly on click. No "Apply" button on desktop. State lives in the URL; back/forward works.
- Changing filters keeps the user near the top of the list, never at a random scroll position.

### Mobile (< 768px)

- No sidebar. A sticky bar under the header: "Filters" button (with active count, e.g. "Filters · 3") and the result count.
- Filters open in a **bottom sheet** with the same sections, and a sticky footer button: **"Show 23 jobs"** (live count) + "Clear all".
- Job rows: same 3 lines; "first seen" moves to line 2's end. Touch targets at least 44px tall.
- No horizontal scrolling, ever.

### Companies page (`/companies`)

- A simple list/table: company name (link to its page) · open jobs count · last checked · "Careers page ↗".
- Sorted by open jobs (most first). Companies with a stale check are muted, with a tooltip explaining why.

### Company page (`/companies/[slug]`)

- Header: company name, "N open jobs", "View careers page ↗", last checked.
- Then the same job rows as `/`, without the company name on line 2.

## 5. States (every list needs all of these)

- **Empty because of filters:** "No jobs match these filters." + the active-filter chips + a "Clear all filters" button.
- **Empty company:** "No open jobs at {company} right now." + link to their careers page.
- **Loading:** skeleton rows with the same height as real rows (no layout shift). No spinners in the list.
- **Error:** one calm line ("Couldn't load jobs. Try again in a minute.") + retry button. Never a stack trace.
- **Long content:** long titles wrap to 2 lines max on desktop, then ellipsis; long company/location text truncates, never pushes the date off the row.

## 6. Accessibility (non-negotiable)

- Semantic HTML: the job list is a `<ul>`, each job an `<li>` with one `<a>`. Filters are real `<input type="checkbox">` with `<label>`, grouped in `<fieldset>` with a `<legend>`.
- Full keyboard use: Tab through filters and rows, Enter opens a job, Esc closes the sheet. Visible focus everywhere.
- The result count updates are announced (`aria-live="polite"`).
- Icons have accessible names or are `aria-hidden` next to text.
- Works at 200% zoom.

## 7. Performance

- The jobs page is server-rendered and cached (already the case). Filtering must not cause a full-page flash.
- No client-side libraries beyond what shadcn needs. No images except tiny inline SVG icons (lucide).
- Lighthouse: performance and accessibility ≥ 95 on mobile.

## 8. Copy & tone

- Plain, short, lowercase-friendly UI copy. "first seen 2 days ago", "Clear all", "Show 23 jobs".
- No marketing language ("Discover your dream career!"). The About page explains in 3 short paragraphs.
- English UI. Job content stays exactly as published.

## 9. Never do

- No cards with heavy padding, no card inside card, no shadows on list items.
- No gradients, glassmorphism, glows, or background blobs.
- No colored category badges, no emoji in the UI.
- No hero section, no illustrations, no stock photos, no company logos.
- No infinite scroll (the list is small; show all, grouped by date).
- No modals for job details: the company's own ad is the detail page.
- No changing stored text (titles, summaries, locations) for display.

## 10. How to work on the UI

1. Read this file and the relevant page's current code.
2. Plan, and list any place where you'd deviate from this file and why.
3. Implement in small commits.
4. Check with Playwright screenshots at 1440px and 390px, in light and dark, including: default list, active filters, empty state, mobile sheet open. Compare against this file and fix differences before reporting.
5. Report what changed and anything you couldn't follow.
