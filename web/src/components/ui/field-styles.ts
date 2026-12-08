/**
 * Shared look of text inputs, textareas and native selects: 6px radius, --input border, --card background, brand
 * focus ring. 44px tall with 16px text on phones (touch targets; stops iOS from zooming), 36px and 14px from 768px.
 * After the user has interacted, an invalid value gets a destructive border (:user-invalid).
 */
export const fieldClass =
  "w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-foreground shadow-[var(--control-shadow,none)] transition-colors duration-100 outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50 user-invalid:border-destructive md:text-sm";
