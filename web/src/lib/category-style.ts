import { CATEGORIES, type Category } from "@yoink/scraper/taxonomy";

const ids = Object.keys(CATEGORIES);

/**
 * A hue per category. Each next category in taxonomy order turns the wheel by the golden angle (~137.5°),
 * so neighbours (Frontend, Backend, Full-stack…) land far apart; the engineering categories, listed first
 * and most common, get the best spread. The color itself is set per theme in globals.css (`.category-badge`).
 */
export function categoryHue(category: string | null): number | undefined {
  const i = category ? ids.indexOf(category as Category) : -1;
  if (i < 0) return undefined;
  return Math.round(25 + i * 137.508) % 360;
}
