import { categoryHue } from "@/lib/category-style";
import { categoryLabel } from "@/lib/labels";
import { cn } from "@/lib/utils";

/** The colored category badge: 24px on job cards, 20px ("sm") in denser lists. Renders nothing for no category. */
export function CategoryBadge({ category, size = "default" }: { category: string | null; size?: "default" | "sm" }) {
  const label = categoryLabel(category);
  if (!label) return null;
  return (
    <span
      style={{ "--category-hue": categoryHue(category) } as React.CSSProperties}
      className={cn(
        "category-badge inline-flex max-w-full min-w-0 items-center rounded-md text-xs font-medium",
        size === "sm" ? "h-5 px-1.5" : "h-6 px-2",
      )}
    >
      <span className="truncate">{label}</span>
    </span>
  );
}
