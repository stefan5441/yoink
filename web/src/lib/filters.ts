// Job filters, kept in URL query params: ?groups=engineering,design&cat=frontend&level=senior&mode=remote&city=Ljubljana
// Pure functions, shared by the server (filtering) and the sidebar (building links).
import {
  CATEGORIES,
  GROUPS,
  SENIORITIES,
  WORK_MODES,
  type Category,
  type Group,
  type Seniority,
  type WorkMode,
} from "@yoink/scraper/taxonomy";
import type { ListedJob } from "./job";
import { GROUP_LABELS, SENIORITY_LABELS, WORK_MODE_LABELS } from "./labels";

export type Filters = {
  groups: Group[];
  categories: Category[];
  seniorities: Seniority[];
  workModes: WorkMode[];
  cities: string[];
};

export const DEFAULT_GROUPS: readonly Group[] = ["engineering", "design"];

export type SearchParams = Record<string, string | string[] | undefined>;

function values(param: string | string[] | undefined): string[] {
  const raw = Array.isArray(param) ? param.join(",") : (param ?? "");
  return raw
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
}

/** Keeps known values only, in the taxonomy's order, without duplicates. */
function known<T extends string>(all: readonly T[], param: string | string[] | undefined): T[] {
  const given = new Set(values(param));
  return all.filter((v) => given.has(v));
}

function uniqueCities(cities: readonly string[]): string[] {
  const seen = new Map<string, string>();
  for (const c of cities) {
    const key = c.toLowerCase();
    if (!seen.has(key)) seen.set(key, c);
  }
  return [...seen.values()];
}

const CATEGORY_IDS = Object.keys(CATEGORIES) as Category[];

export function parseFilters(params: SearchParams): Filters {
  // No groups param means the defaults; an empty one means none.
  const groups = params.groups === undefined ? [...DEFAULT_GROUPS] : known(GROUPS, params.groups);
  return {
    groups,
    categories: known(CATEGORY_IDS, params.cat).filter((c) => groups.includes(CATEGORIES[c].group)),
    seniorities: known(SENIORITIES, params.level),
    workModes: known(WORK_MODES, params.mode),
    cities: uniqueCities(values(params.city)),
  };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v) => b.includes(v));
}

/** Query string without the leading "?", "" for the default view. Commas stay readable. */
export function serializeFilters(f: Filters): string {
  const parts: string[] = [];
  const add = (key: string, vals: readonly string[]) =>
    parts.push(`${key}=${vals.map(encodeURIComponent).join(",")}`);
  if (!sameSet(f.groups, DEFAULT_GROUPS)) add("groups", f.groups);
  if (f.categories.length) add("cat", f.categories);
  if (f.seniorities.length) add("level", f.seniorities);
  if (f.workModes.length) add("mode", f.workModes);
  if (f.cities.length) add("city", f.cities);
  return parts.join("&");
}

export function isDefault(f: Filters): boolean {
  return serializeFilters(f) === "";
}

export type FilterChip = { key: string; label: string; next: Filters };

/**
 * One removable chip per active filter, each with the filters that remain without it. Groups that differ
 * from the default are one "Show: …" chip that resets them (dropping categories of groups that go away).
 */
export function activeFilterChips(f: Filters): FilterChip[] {
  const chips: FilterChip[] = [];
  if (!sameSet(f.groups, DEFAULT_GROUPS)) {
    const groups = [...DEFAULT_GROUPS];
    chips.push({
      key: "groups",
      label: `Show: ${f.groups.length ? f.groups.map((g) => GROUP_LABELS[g]).join(", ") : "nothing"}`,
      next: { ...f, groups, categories: f.categories.filter((c) => groups.includes(CATEGORIES[c].group)) },
    });
  }
  for (const c of f.categories)
    chips.push({ key: `cat:${c}`, label: CATEGORIES[c].label, next: toggleFilter(f, "categories", c) });
  for (const s of f.seniorities)
    chips.push({ key: `level:${s}`, label: SENIORITY_LABELS[s], next: toggleFilter(f, "seniorities", s) });
  for (const m of f.workModes)
    chips.push({ key: `mode:${m}`, label: WORK_MODE_LABELS[m], next: toggleFilter(f, "workModes", m) });
  for (const c of f.cities) chips.push({ key: `city:${c.toLowerCase()}`, label: c, next: toggleFilter(f, "cities", c) });
  return chips;
}

type Dimension = "groups" | "categories" | "seniorities" | "workModes" | "cities";

function toggled<T extends string>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** Turns one value on or off. Turning a group off also drops its categories. */
export function toggleFilter(f: Filters, dimension: Dimension, value: string): Filters {
  switch (dimension) {
    case "groups": {
      const groups = GROUPS.filter((g) => toggled(f.groups, value as Group).includes(g));
      return { ...f, groups, categories: f.categories.filter((c) => groups.includes(CATEGORIES[c].group)) };
    }
    case "categories":
      return { ...f, categories: CATEGORY_IDS.filter((c) => toggled(f.categories, value as Category).includes(c)) };
    case "seniorities":
      return { ...f, seniorities: SENIORITIES.filter((s) => toggled(f.seniorities, value as Seniority).includes(s)) };
    case "workModes":
      return { ...f, workModes: WORK_MODES.filter((m) => toggled(f.workModes, value as WorkMode).includes(m)) };
    case "cities": {
      const has = f.cities.some((c) => c.toLowerCase() === value.toLowerCase());
      return {
        ...f,
        cities: has ? f.cities.filter((c) => c.toLowerCase() !== value.toLowerCase()) : [...f.cities, value],
      };
    }
  }
}

function matches(job: ListedJob, f: Filters, skip: readonly Dimension[] = []): boolean {
  if (!skip.includes("groups") && !f.groups.includes(job.group as Group)) return false;
  if (!skip.includes("categories") && f.categories.length && !f.categories.includes(job.category as Category)) return false;
  if (!skip.includes("seniorities") && f.seniorities.length && !f.seniorities.includes(job.seniority as Seniority))
    return false;
  if (!skip.includes("workModes") && f.workModes.length && !f.workModes.includes(job.workMode as WorkMode)) return false;
  if (!skip.includes("cities") && f.cities.length) {
    const wanted = new Set(f.cities.map((c) => c.toLowerCase()));
    if (!job.cities.some((c) => wanted.has(c.toLowerCase()))) return false;
  }
  return true;
}

export function applyFilters<T extends ListedJob>(jobs: readonly T[], f: Filters): T[] {
  return jobs.filter((job) => matches(job, f));
}

export type Facets = {
  groups: Map<string, number>;
  categories: Map<string, number>;
  seniorities: Map<string, number>;
  workModes: Map<string, number>;
  /** Every city any job is in, with its count against the active filters; most jobs overall first. */
  cities: { name: string; count: number }[];
};

function countBy(jobs: readonly ListedJob[], key: (j: ListedJob) => string | null): Map<string, number> {
  const counts = new Map<string, number>();
  for (const j of jobs) {
    const k = key(j);
    if (k) counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

/** Counts per option, each counted against every other active filter (the usual facet behaviour). */
export function facetCounts(jobs: readonly ListedJob[], f: Filters): Facets {
  const without = (...d: Dimension[]) => jobs.filter((j) => matches(j, f, d));

  // Every city of every job is listed (0 when nothing matches), in a stable order: most jobs overall first.
  const cityCounts = new Map<string, { name: string; count: number; total: number }>();
  for (const j of jobs) {
    for (const name of uniqueCities(j.cities)) {
      const key = name.toLowerCase();
      const entry = cityCounts.get(key) ?? { name, count: 0, total: 0 };
      entry.total++;
      cityCounts.set(key, entry);
    }
  }
  for (const j of without("cities")) {
    for (const name of uniqueCities(j.cities)) cityCounts.get(name.toLowerCase())!.count++;
  }

  return {
    // Categories live inside groups, so group counts ignore the category filter too.
    groups: countBy(without("groups", "categories"), (j) => j.group),
    categories: countBy(without("categories"), (j) => j.category),
    seniorities: countBy(without("seniorities"), (j) => j.seniority),
    workModes: countBy(without("workModes"), (j) => j.workMode),
    cities: [...cityCounts.values()]
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "sl"))
      .map(({ name, count }) => ({ name, count })),
  };
}
