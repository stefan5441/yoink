// Display labels for the taxonomy. Categories carry their own labels in the shared taxonomy.
import { CATEGORIES, type Category, type Group, type Seniority, type WorkMode } from "@yoink/scraper/taxonomy";

export const GROUP_LABELS: Record<Group, string> = {
  engineering: "Engineering",
  design: "Design",
  product: "Product & Delivery",
  it_ops: "IT Operations",
  business: "Business",
};

export const SENIORITY_LABELS: Record<Seniority, string> = {
  student: "Student / Intern",
  junior: "Junior",
  mid: "Mid",
  senior: "Senior",
  lead: "Lead / Principal",
  manager: "Manager",
  unspecified: "Unspecified",
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  onsite: "On-site",
  hybrid: "Hybrid",
  remote: "Remote",
  unspecified: "Unspecified",
};

export function categoryLabel(category: string | null): string | null {
  if (!category) return null;
  return CATEGORIES[category as Category]?.label ?? category;
}
