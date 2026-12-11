"use client";

import Image from "next/image";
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
 * The logo icon and the `yoink` wordmark, which link home. Its text is colored like a nav link:
 * muted, and foreground on hover or on the home page.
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

function WordmarkLink({ current }: { current: boolean }) {
  return (
    <Link
      href="/"
      aria-current={current ? "page" : undefined}
      className={cn(
        // Colored like a nav link: muted, foreground on hover and on the current page (home).
        "flex h-full items-center gap-2 rounded-md transition-colors duration-100 hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2",
        current ? "text-foreground" : "text-muted-foreground",
      )}
    >
      <Image src="/favicon.svg" alt="" width={32} height={32} className="size-8 rounded-md" />
      <span className="text-lg font-semibold">yoink</span>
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
