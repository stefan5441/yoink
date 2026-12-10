import { categoryHue } from "@/lib/category-style";
import { categoryLabel } from "@/lib/labels";

/** The colored category badge on job cards. Renders nothing for no category. */
export function CategoryBadge({ category }: { category: string | null }) {
  const label = categoryLabel(category);
  if (!label) return null;
  return (
    <span
      style={{ "--category-hue": categoryHue(category) } as React.CSSProperties}
      className="category-badge inline-flex h-6 max-w-full min-w-0 items-center rounded-md px-2 text-xs font-medium"
    >
      <span className="truncate">{label}</span>
    </span>
  );
}
