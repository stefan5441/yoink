"use client";

import { SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useFilterNavigation } from "@/components/use-filter-navigation";
import { parseFilters } from "@/lib/filters";

/**
 * The filters as a bottom sheet, for narrow screens. Filters apply as they are clicked, like on desktop;
 * the footer shows the live count and closes the sheet.
 */
export function FilterSheet({
  activeCount,
  resultCount,
  children,
}: {
  activeCount: number;
  resultCount: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const { go } = useFilterNavigation();

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" className="h-11 px-3" />}>
        <SlidersHorizontalIcon aria-hidden />
        Filters
        {activeCount > 0 && <span className="tabular-nums"> · {activeCount}</span>}
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] gap-0 rounded-t-lg">
        <SheetHeader className="border-b py-3">
          <SheetTitle>Filters</SheetTitle>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        <div className="flex items-center gap-2 border-t bg-popover p-4">
          <Button
            variant="ghost"
            className="h-11"
            disabled={activeCount === 0}
            onClick={() => go(parseFilters({}))}
          >
            Clear all
          </Button>
          <Button className="h-11 flex-1 tabular-nums" onClick={() => setOpen(false)}>
            Show {resultCount} {resultCount === 1 ? "job" : "jobs"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
