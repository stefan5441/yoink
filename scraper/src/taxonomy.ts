// Job taxonomy and the pure rules around it. Source of truth: docs/design.md.

export const GROUPS = ["engineering", "design", "product", "it_ops", "business"] as const;
export type Group = (typeof GROUPS)[number];

export const CATEGORIES = {
  // Engineering
  frontend: { group: "engineering", label: "Frontend" },
  backend: { group: "engineering", label: "Backend" },
  fullstack: { group: "engineering", label: "Full-stack" },
  mobile: { group: "engineering", label: "Mobile" },
  general: { group: "engineering", label: "General" },
  devops: { group: "engineering", label: "DevOps / Cloud / Platform" },
  data_engineering: { group: "engineering", label: "Data Engineering" },
  data_science: { group: "engineering", label: "Data Science / ML / AI" },
  data_analytics: { group: "engineering", label: "Data Analytics / BI" },
  qa: { group: "engineering", label: "QA / Test Automation" },
  security: { group: "engineering", label: "Security" },
  embedded: { group: "engineering", label: "Embedded / Hardware" },
  gamedev: { group: "engineering", label: "Game Development" },
  // Design
  ux_ui: { group: "design", label: "UX/UI & Product Design" },
  graphic: { group: "design", label: "Graphic / Visual / Brand" },
  motion_3d: { group: "design", label: "Motion / 3D / Game Art" },
  // Product & Delivery
  product_manager: { group: "product", label: "Product Manager" },
  product_owner: { group: "product", label: "Product Owner" },
  project_manager: { group: "product", label: "Project / Delivery Manager" },
  scrum_master: { group: "product", label: "Scrum Master / Agile Coach" },
  // IT Operations
  it_support: { group: "it_ops", label: "IT Support / Helpdesk" },
  sysadmin: { group: "it_ops", label: "Sysadmin / Network" },
  // Business
  sales: { group: "business", label: "Sales" },
  marketing: { group: "business", label: "Marketing" },
  hr: { group: "business", label: "HR" },
  finance: { group: "business", label: "Finance" },
  customer_success: { group: "business", label: "Customer Success" },
  operations: { group: "business", label: "Operations" },
  other: { group: "business", label: "Other" },
} as const satisfies Record<string, { group: Group; label: string }>;

export type Category = keyof typeof CATEGORIES;
export const CATEGORY_IDS = Object.keys(CATEGORIES) as [Category, ...Category[]];

export const SENIORITIES = ["student", "junior", "mid", "senior", "lead", "manager", "unspecified"] as const;
export type Seniority = (typeof SENIORITIES)[number];

export const WORK_MODES = ["onsite", "hybrid", "remote", "unspecified"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

/** The LLM only picks a category; the group always follows from it. */
export function groupForCategory(category: Category): Group {
  return CATEGORIES[category].group;
}

/**
 * Location rule: shown only if Slovenia is one of the locations. "EU" alone
 * (e.g. "Remote (EU)") doesn't count; the ad must also name Slovenia.
 */
export function isInSlovenia(countries: readonly string[]): boolean {
  return countries.some((c) => {
    const code = c.trim().toUpperCase();
    return code === "SI";
  });
}

/**
 * Location default: every tracked company is Slovenian, so a job without a
 * job-specific location is assumed to be in Slovenia and flagged as inferred.
 * An inferred location never carries cities. A job can be in several cities
 * ("Ljubljana, Maribor"); cities is empty when unknown.
 */
export function resolveLocation(input: {
  cities: readonly string[];
  countries: readonly string[];
  locationInferred: boolean;
}): { cities: string[]; countries: string[]; locationInferred: boolean } {
  const { cities, countries } = normalizePlaces(input.cities, input.countries);
  if (input.locationInferred || countries.length === 0) {
    return { cities: [], countries: ["SI"], locationInferred: true };
  }
  return { cities, countries, locationInferred: false };
}

/**
 * World regions stored in countries next to ISO codes, like "EU". A region is
 * an explicit location outside Slovenia: it never makes a job Slovenian, and
 * EMEA includes Slovenia only when the ad also names it ("SI" listed too).
 */
export const REGIONS = ["APAC", "EMEA", "LATAM", "NORAM"] as const;

const REGION_ALIASES: Record<string, (typeof REGIONS)[number]> = {
  apac: "APAC", apj: "APAC", "asia pacific": "APAC", "asia-pacific": "APAC", "asia and pacific": "APAC",
  emea: "EMEA",
  latam: "LATAM", "latin america": "LATAM", "south america": "LATAM",
  noram: "NORAM", "north america": "NORAM", amer: "NORAM", amers: "NORAM",
};

/** A region code for a region name ("Asia-Pacific" → "APAC"), or null. */
export function regionCode(place: string): (typeof REGIONS)[number] | null {
  return REGION_ALIASES[place.replace(/\s+/g, " ").trim().toLowerCase()] ?? null;
}

/**
 * Trims and dedupes cities and countries, upper-cases country codes, turns
 * region names into region codes, and moves a region the model put among the
 * cities ("APAC") into countries.
 */
export function normalizePlaces(
  cities: readonly string[],
  countries: readonly string[],
): { cities: string[]; countries: string[] } {
  const outCities: string[] = [];
  const outCountries: string[] = [];
  for (const c of countries) {
    const t = c.trim();
    if (t) outCountries.push(regionCode(t) ?? t.toUpperCase());
  }
  for (const c of cities) {
    const t = c.replace(/\s+/g, " ").trim();
    if (!t) continue;
    const region = regionCode(t);
    if (region) outCountries.push(region);
    else outCities.push(t);
  }
  return { cities: [...new Set(outCities)], countries: [...new Set(outCountries)] };
}

function sameSite(a: URL, b: URL): boolean {
  const strip = (h: string) => h.replace(/^www\./, "");
  const ha = strip(a.hostname);
  const hb = strip(b.hostname);
  return ha === hb || ha.endsWith("." + hb) || hb.endsWith("." + ha);
}

/**
 * Make a job URL absolute and keep it only if it's on the careers page's site
 * (domain or subdomain) or on a host the careers page links to (embedded job
 * boards). Anything else falls back to careersUrl.
 */
export function resolveJobUrl(
  url: string | null | undefined,
  pageLinks: readonly string[],
  careersUrl: string,
): { url: string; warning?: string } {
  if (!url || !url.trim()) return { url: careersUrl };
  let abs: URL;
  try {
    abs = new URL(url.trim(), careersUrl);
  } catch {
    return { url: careersUrl, warning: `invalid url "${url}"` };
  }
  if (abs.protocol !== "http:" && abs.protocol !== "https:") {
    return { url: careersUrl, warning: `non-http url "${url}"` };
  }
  const href = abs.href;
  const linkedHost = pageLinks.some((l) => {
    try {
      return new URL(l).hostname === abs.hostname;
    } catch {
      return false;
    }
  });
  if (linkedHost || sameSite(abs, new URL(careersUrl))) return { url: href };
  return { url: careersUrl, warning: `url not on careers site or a host it links to: ${href}` };
}

/** Collapse whitespace and lowercase, for duplicate detection. */
export function normalizeTitle(title: string): string {
  return title.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}
