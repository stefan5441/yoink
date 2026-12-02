"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { CATEGORIES, GROUPS, SENIORITIES, WORK_MODES, type Category } from "@yoink/scraper/taxonomy";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { isDefault, parseFilters, serializeFilters, toggleFilter, type Filters } from "@/lib/filters";
import { GROUP_LABELS, SENIORITY_LABELS, WORK_MODE_LABELS } from "@/lib/labels";

export type FacetCounts = {
  groups: Record<string, number>;
  categories: Record<string, number>;
  seniorities: Record<string, number>;
  workModes: Record<string, number>;
  cities: { name: string; count: number }[];
};

type Dimension = Parameters<typeof toggleFilter>[1];

const CITIES_SHOWN = 8;

export function FilterPanel({ filters, counts }: { filters: Filters; counts: FacetCounts }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [allCities, setAllCities] = useState(false);

  function go(next: Filters) {
    const qs = serializeFilters(next);
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }
  const toggle = (dimension: Dimension, value: string) => go(toggleFilter(filters, dimension, value));

  const categories = (Object.keys(CATEGORIES) as Category[]).filter(
    (c) => filters.groups.includes(CATEGORIES[c].group) && (counts.categories[c] || filters.categories.includes(c)),
  );
  const selectedCities = new Set(filters.cities.map((c) => c.toLowerCase()));
  // Selected cities first, so they stay visible when the list is collapsed.
  const cities = [
    ...filters.cities
      .filter((c) => !counts.cities.some((o) => o.name.toLowerCase() === c.toLowerCase()))
      .map((name) => ({ name, count: 0 })),
    ...counts.cities,
  ].sort((a, b) => Number(selectedCities.has(b.name.toLowerCase())) - Number(selectedCities.has(a.name.toLowerCase())));
  const visibleCities = allCities ? cities : cities.slice(0, CITIES_SHOWN);

  return (
    <div className="flex flex-col gap-6 transition-opacity data-[pending=true]:opacity-60" data-pending={pending}>
      <FilterGroup title="Show">
        {GROUPS.map((g) => (
          <Option
            key={g}
            label={GROUP_LABELS[g]}
            count={counts.groups[g] ?? 0}
            checked={filters.groups.includes(g)}
            onChange={() => toggle("groups", g)}
          />
        ))}
      </FilterGroup>

      {categories.length > 0 && (
        <FilterGroup title="Category">
          {categories.map((c) => (
            <Option
              key={c}
              label={CATEGORIES[c].label}
              count={counts.categories[c] ?? 0}
              checked={filters.categories.includes(c)}
              onChange={() => toggle("categories", c)}
            />
          ))}
        </FilterGroup>
      )}

      <FilterGroup title="Seniority">
        {SENIORITIES.filter((s) => counts.seniorities[s] || filters.seniorities.includes(s)).map((s) => (
          <Option
            key={s}
            label={SENIORITY_LABELS[s]}
            count={counts.seniorities[s] ?? 0}
            checked={filters.seniorities.includes(s)}
            onChange={() => toggle("seniorities", s)}
          />
        ))}
      </FilterGroup>

      <FilterGroup title="Work mode">
        {WORK_MODES.filter((m) => counts.workModes[m] || filters.workModes.includes(m)).map((m) => (
          <Option
            key={m}
            label={WORK_MODE_LABELS[m]}
            count={counts.workModes[m] ?? 0}
            checked={filters.workModes.includes(m)}
            onChange={() => toggle("workModes", m)}
          />
        ))}
      </FilterGroup>

      {cities.length > 0 && (
        <FilterGroup title="City">
          {visibleCities.map((c) => (
            <Option
              key={c.name}
              label={c.name}
              count={c.count}
              checked={selectedCities.has(c.name.toLowerCase())}
              onChange={() => toggle("cities", c.name)}
            />
          ))}
          {cities.length > CITIES_SHOWN && (
            <Button variant="link" size="sm" className="h-auto self-start px-0" onClick={() => setAllCities(!allCities)}>
              {allCities ? "Show fewer" : `Show all ${cities.length}`}
            </Button>
          )}
        </FilterGroup>
      )}

      {!isDefault(filters) && (
        <Button variant="outline" size="sm" className="self-start" onClick={() => go(parseFilters({}))}>
          Clear filters
        </Button>
      )}
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</legend>
      {children}
    </fieldset>
  );
}

function Option({
  label,
  count,
  checked,
  onChange,
}: {
  label: string;
  count: number;
  checked: boolean;
  onChange: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      <span className="flex-1">{label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
    </label>
  );
}
