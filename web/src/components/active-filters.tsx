"use client";

import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFilterNavigation } from "@/components/use-filter-navigation";
import { activeFilterChips, parseFilters, type Filters } from "@/lib/filters";
import { cn } from "@/lib/utils";

/** One removable chip per active filter, plus "Clear all". Renders nothing when no filter is active. */
export function ActiveFilters({ filters, className }: { filters: Filters; className?: string }) {
  const { go } = useFilterNavigation();
  const chips = activeFilterChips(filters);
  if (chips.length === 0) return null;

  return (
    <ul aria-label="Active filters" className={cn("flex flex-wrap items-center gap-2", className)}>
      {chips.map((chip) => (
        <li key={chip.key}>
          <Chip label={chip.label} onRemove={() => go(chip.next)} />
        </li>
      ))}
      <li>
        <button
          type="button"
          onClick={() => go(parseFilters({}))}
          className="relative h-7 rounded-md px-2 after:absolute after:inset-x-0 after:-inset-y-2 md:after:hidden text-meta text-subtle-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          Clear all
        </button>
      </li>
    </ul>
  );
}

/** The list's empty state when filters match nothing: the message, the chips, and one way out. */
export function NoMatches({ filters }: { filters: Filters }) {
  const { go } = useFilterNavigation();
  const chips = activeFilterChips(filters);
  return (
    <div className="flex flex-col items-center gap-4 border-y px-3 py-12 text-center">
      <p className="text-sm text-subtle-foreground">No jobs match these filters.</p>
      <ul aria-label="Active filters" className="flex flex-wrap justify-center gap-2">
        {chips.map((chip) => (
          <li key={chip.key}>
            <Chip label={chip.label} onRemove={() => go(chip.next)} />
          </li>
        ))}
      </ul>
      <Button variant="outline" onClick={() => go(parseFilters({}))}>
        Clear all filters
      </Button>
    </div>
  );
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <button
      type="button"
      onClick={onRemove}
      aria-label={`Remove filter: ${label}`}
      className="relative inline-flex h-7 items-center gap-1 rounded-md border after:absolute after:inset-x-0 after:-inset-y-2 md:after:hidden px-2 text-meta text-subtle-foreground transition-colors duration-100 hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      {label}
      <XIcon aria-hidden className="size-3.5 text-muted-foreground" />
    </button>
  );
}
