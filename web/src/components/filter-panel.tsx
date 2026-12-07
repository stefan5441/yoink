"use client";

import { ChevronDownIcon } from "lucide-react";
import { useId, useState } from "react";
import { CATEGORIES, GROUPS, SENIORITIES, WORK_MODES, type Category } from "@yoink/scraper/taxonomy";
import { useFilterNavigation } from "@/components/use-filter-navigation";
import { inSelectedGroups, toggleFilter, type Filters } from "@/lib/filters";
import { GROUP_LABELS, SENIORITY_LABELS, WORK_MODE_LABELS } from "@/lib/labels";
import { cn } from "@/lib/utils";

export type FacetCounts = {
  groups: Record<string, number>;
  categories: Record<string, number>;
  seniorities: Record<string, number>;
  workModes: Record<string, number>;
  cities: { name: string; count: number }[];
};

type Dimension = Parameters<typeof toggleFilter>[1];

const CITIES_SHOWN = 8;

/** The filter sidebar (and the mobile sheet's body). Every click applies at once, through the URL. */
export function FilterPanel({ filters, counts }: { filters: Filters; counts: FacetCounts }) {
  const { go, pending } = useFilterNavigation();
  const [allCities, setAllCities] = useState(false);
  const toggle = (dimension: Dimension, value: string) => go(toggleFilter(filters, dimension, value));

  // Only categories of the groups shown; options with no matches stay, disabled, so the list doesn't jump.
  const categories = (Object.keys(CATEGORIES) as Category[]).filter((c) => inSelectedGroups(filters.groups, c));
  const selectedCities = new Set(filters.cities.map((c) => c.toLowerCase()));
  // Selected cities first, so they stay visible when the list is cut short.
  const cities = [
    ...filters.cities
      .filter((c) => !counts.cities.some((o) => o.name.toLowerCase() === c.toLowerCase()))
      .map((name) => ({ name, count: 0 })),
    ...counts.cities,
  ].sort((a, b) => Number(selectedCities.has(b.name.toLowerCase())) - Number(selectedCities.has(a.name.toLowerCase())));
  const visibleCities = allCities ? cities : cities.slice(0, Math.max(CITIES_SHOWN, filters.cities.length));

  return (
    <div
      className="flex flex-col gap-6 transition-opacity duration-100 data-[pending=true]:opacity-60"
      data-pending={pending}
    >
      <Section title="Area">
        {GROUPS.map((g) => (
          <Option
            key={g}
            label={GROUP_LABELS[g]}
            count={counts.groups[g] ?? 0}
            checked={filters.groups.includes(g)}
            onChange={() => toggle("groups", g)}
          />
        ))}
      </Section>

      {categories.length > 0 && (
        <Section title="Category">
          {categories.map((c) => (
            <Option
              key={c}
              label={CATEGORIES[c].label}
              count={counts.categories[c] ?? 0}
              checked={filters.categories.includes(c)}
              onChange={() => toggle("categories", c)}
            />
          ))}
        </Section>
      )}

      <Section title="Seniority" collapsible active={filters.seniorities.length}>
        {SENIORITIES.map((s) => (
          <Option
            key={s}
            label={SENIORITY_LABELS[s]}
            count={counts.seniorities[s] ?? 0}
            checked={filters.seniorities.includes(s)}
            onChange={() => toggle("seniorities", s)}
          />
        ))}
      </Section>

      <Section title="Work mode" collapsible active={filters.workModes.length}>
        {WORK_MODES.map((m) => (
          <Option
            key={m}
            label={WORK_MODE_LABELS[m]}
            count={counts.workModes[m] ?? 0}
            checked={filters.workModes.includes(m)}
            onChange={() => toggle("workModes", m)}
          />
        ))}
      </Section>

      {cities.length > 0 && (
        <Section title="City" collapsible active={filters.cities.length}>
          {visibleCities.map((c) => (
            <Option
              key={c.name}
              label={c.name}
              count={c.count}
              checked={selectedCities.has(c.name.toLowerCase())}
              onChange={() => toggle("cities", c.name)}
            />
          ))}
          {cities.length > visibleCities.length || allCities ? (
            <button
              type="button"
              className="flex min-h-11 items-center self-start rounded-md text-meta text-subtle-foreground underline-offset-4 hover:text-foreground hover:underline md:min-h-7"
              onClick={() => setAllCities(!allCities)}
            >
              {allCities ? "Show fewer" : `Show all ${cities.length}`}
            </button>
          ) : null}
        </Section>
      )}
    </div>
  );
}

/**
 * A fieldset of options. Collapsible ones start closed, open by themselves when one of their filters
 * becomes active, and show how many are active ("Seniority · 2").
 */
function Section({
  title,
  collapsible = false,
  active = 0,
  children,
}: {
  title: string;
  collapsible?: boolean;
  active?: number;
  children: React.ReactNode;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(!collapsible || active > 0);
  const [lastActive, setLastActive] = useState(active);
  if (active !== lastActive) {
    setLastActive(active);
    if (active > lastActive) setOpen(true);
  }

  const label = (
    <>
      {title}
      {active > 0 && <span className="tabular-nums"> · {active}</span>}
    </>
  );
  const legendClass = "text-xs font-medium tracking-wide text-muted-foreground uppercase";

  return (
    <fieldset className="min-w-0">
      <legend className="w-full">
        {collapsible ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen(!open)}
            className={cn(
              legendClass,
              "flex min-h-11 w-full items-center justify-between rounded-md hover:text-foreground md:min-h-8",
            )}
          >
            <span>{label}</span>
            <ChevronDownIcon
              aria-hidden
              className={cn("size-4 transition-transform duration-150 ease-out", open && "rotate-180")}
            />
          </button>
        ) : (
          <span className={cn(legendClass, "flex min-h-8 items-center")}>{label}</span>
        )}
      </legend>
      <div
        id={panelId}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-150 ease-out",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
        )}
      >
        <div className="-mx-1 flex min-h-0 flex-col overflow-hidden px-1">{children}</div>
      </div>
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
  const disabled = count === 0 && !checked;
  return (
    <label
      className={cn(
        "flex min-h-11 items-center gap-2 text-sm md:min-h-7",
        disabled ? "text-muted-foreground" : "cursor-pointer",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        className="size-4 shrink-0 accent-brand focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default"
      />
      <span className="min-w-0 flex-1">{label}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
    </label>
  );
}
