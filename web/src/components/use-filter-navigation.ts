"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { serializeFilters, type Filters } from "@/lib/filters";

/** The id of the element that wraps the job list; filter changes scroll back to its top. */
export const RESULTS_ID = "results";

/**
 * Applies filters by replacing the URL (no full-page reload, back/forward works). If the user had scrolled
 * past the top of the list, it scrolls back there, so a shorter list never leaves them at a random spot.
 */
export function useFilterNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function go(next: Filters) {
    const results = document.getElementById(RESULTS_ID);
    if (results) {
      const offset = parseFloat(getComputedStyle(results).scrollMarginTop) || 0;
      if (results.getBoundingClientRect().top < offset) results.scrollIntoView({ block: "start" });
    }
    const qs = serializeFilters(next);
    startTransition(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
  }

  return { go, pending };
}
