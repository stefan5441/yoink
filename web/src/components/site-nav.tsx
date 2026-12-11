"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/jobs", label: "Jobs" },
  { href: "/companies", label: "Companies" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

/** The pathname is per request, so the links render first without a current page, then stream in. */
export function SiteNav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} />}>
      <CurrentNavLinks />
    </Suspense>
  );
}

/**
 * The `yoink` wordmark, which links home: bold, a little letter-spaced, with the one gradient in the UI.
 * It has no visible current-page marker; on the home page it is only `aria-current`.
 */
export function Wordmark() {
  return (
    <Suspense fallback={<WordmarkLink current={false} />}>
      <CurrentWordmark />
    </Suspense>
  );
}

function CurrentWordmark() {
  return <WordmarkLink current={usePathname() === "/"} />;
}

const GRADIENT = "bg-linear-to-r from-blue-600 to-violet-600 dark:from-blue-400 dark:to-violet-400";

function WordmarkLink({ current }: { current: boolean }) {
  return (
    <Link
      href="/"
      aria-current={current ? "page" : undefined}
      className="flex h-full items-center rounded-md focus-visible:outline-2 focus-visible:-outline-offset-2"
    >
      <span className={cn(GRADIENT, "bg-clip-text text-xl font-bold tracking-wider text-transparent")}>yoink</span>
    </Link>
  );
}

function CurrentNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="flex h-full items-center gap-3 text-meta sm:gap-8 sm:text-sm">
      {nav.map((item) => {
        const current = !!pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              // Only the text color marks the current page: foreground, against muted for the others.
              "rounded-md transition-colors duration-100 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2",
              current ? "font-medium text-foreground" : "text-muted-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
