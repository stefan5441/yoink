"use client";

import { Popover } from "@base-ui/react/popover";
import { CATEGORIES, GROUPS, SENIORITIES, WORK_MODES, type Category } from "@yoink/scraper/taxonomy";
import { ChevronDownIcon, SearchIcon } from "lucide-react";
import { useId, useState } from "react";
import type { FacetCounts } from "@/components/filter-panel";
import { useFilterNavigation } from "@/components/use-filter-navigation";
import { inSelectedGroups, toggleFilter, type Filters } from "@/lib/filters";
import { GROUP_LABELS, SENIORITY_LABELS, WORK_MODE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

type Dimension = Parameters<typeof toggleFilter>[1];
type Option = { value: string; label: string; count: number };

/** The desktop filters: one searchable multi-select dropdown per dimension, above the list. Applies instantly via the URL. */
export function FilterBar({ filters, counts }: { filters: Filters; counts: FacetCounts }) {
  const { go, pending } = useFilterNavigation();
  const toggle = (dimension: Dimension, value: string) => go(toggleFilter(filters, dimension, value));

  const categories = (Object.keys(CATEGORIES) as Category[]).filter((c) => inSelectedGroups(filters.groups, c));
  const cities: Option[] = [
    ...counts.cities.map((c) => ({ value: c.name, label: c.name, count: c.count })),
    ...filters.cities
      .filter((c) => !counts.cities.some((o) => o.name.toLowerCase() === c.toLowerCase()))
      .map((name) => ({ value: name, label: name, count: 0 })),
  ];

  return (
    <div
      role="group"
      aria-label="Filters"
      data-pending={pending}
      className="hidden flex-wrap items-center gap-2 transition-opacity duration-100 data-[pending=true]:opacity-60 md:flex"
    >
      <MultiSelect
        title="Area"
        selected={filters.groups}
        options={GROUPS.map((g) => ({ value: g, label: GROUP_LABELS[g], count: counts.groups[g] ?? 0 }))}
        onToggle={(v) => toggle("groups", v)}
      />
      {categories.length > 0 && (
        <MultiSelect
          title="Category"
          selected={filters.categories}
          options={categories.map((c) => ({ value: c, label: CATEGORIES[c].label, count: counts.categories[c] ?? 0 }))}
          onToggle={(v) => toggle("categories", v)}
        />
      )}
      <MultiSelect
        title="Seniority"
        selected={filters.seniorities}
        options={SENIORITIES.map((s) => ({ value: s, label: SENIORITY_LABELS[s], count: counts.seniorities[s] ?? 0 }))}
        onToggle={(v) => toggle("seniorities", v)}
      />
      <MultiSelect
        title="Work mode"
        selected={filters.workModes}
        options={WORK_MODES.map((m) => ({ value: m, label: WORK_MODE_LABELS[m], count: counts.workModes[m] ?? 0 }))}
        onToggle={(v) => toggle("workModes", v)}
      />
      {cities.length > 0 && (
        <MultiSelect
          title="City"
          selected={filters.cities}
          options={cities}
          onToggle={(v) => toggle("cities", v)}
          caseInsensitive
        />
      )}
    </div>
  );
}

function MultiSelect({
  title,
  options,
  selected,
  onToggle,
  caseInsensitive = false,
}: {
  title: string;
  options: Option[];
  selected: readonly string[];
  onToggle: (value: string) => void;
  caseInsensitive?: boolean;
}) {
  const [query, setQuery] = useState("");
  const searchId = useId();
  const norm = (s: string) => (caseInsensitive ? s.toLowerCase() : s);
  const chosen = new Set(selected.map(norm));
  const q = query.trim().toLowerCase();
  const shown = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  return (
    <Popover.Root onOpenChange={(open) => !open && setQuery("")}>
      <Popover.Trigger
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-md border bg-card px-3 text-sm shadow-[var(--control-shadow,none)] transition-colors duration-100 hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2",
          selected.length > 0 ? "font-medium text-foreground" : "text-subtle-foreground",
        )}
      >
        {title}
        {selected.length > 0 && <span className="tabular-nums"> · {selected.length}</span>}
        <ChevronDownIcon aria-hidden className="size-4 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="start" sideOffset={4} className="z-50">
          <Popover.Popup
            aria-label={title}
            className="w-64 rounded-lg border bg-popover p-2 text-popover-foreground shadow-md outline-none"
          >
            <div className="relative">
              <label htmlFor={searchId} className="sr-only">
                Search {title.toLowerCase()}
              </label>
              <SearchIcon
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                autoComplete="off"
                className="h-8 w-full rounded-md border border-input bg-background pr-2 pl-8 text-sm placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1"
              />
            </div>
            <fieldset className="mt-2 max-h-64 overflow-y-auto">
              <legend className="sr-only">{title}</legend>
              {shown.length === 0 && <p className="px-2 py-2 text-meta text-muted-foreground">No matches</p>}
              {shown.map((o) => {
                const checked = chosen.has(norm(o.value));
                const disabled = o.count === 0 && !checked;
                return (
                  <label
                    key={o.value}
                    className={cn(
                      "flex min-h-8 items-center gap-2 rounded-sm px-2 text-sm",
                      disabled ? "text-muted-foreground" : "cursor-pointer hover:bg-hover",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => onToggle(o.value)}
                      className="size-4 shrink-0 accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default"
                    />
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{o.count}</span>
                  </label>
                );
              })}
            </fieldset>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
