"use client";

import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";

/** A small hover/focus tooltip. The trigger renders as a focusable button so keyboard users reach it too. */
export function Tooltip({ content, children }: { content: React.ReactNode; children: React.ReactNode }) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger
        delay={100}
        render={<button type="button" />}
        className="cursor-help rounded-sm underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        {children}
      </TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Positioner sideOffset={8} className="z-50">
          <TooltipPrimitive.Popup className="max-w-64 rounded-md border bg-popover px-3 py-2 text-meta text-popover-foreground shadow-md transition-opacity duration-150 ease-out data-ending-style:opacity-0 data-starting-style:opacity-0">
            {content}
          </TooltipPrimitive.Popup>
        </TooltipPrimitive.Positioner>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
