"use client";

import Image from "next/image";
import Link from "next/link";
import { MenuIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { GITHUB_URL } from "@/components/github";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/jobs", label: "Jobs" },
  { href: "/companies", label: "Companies" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

/** The inline nav, from 768px. The pathname is per request, so the links render first without a current page, then stream in. */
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
    <nav aria-label="Main" className="hidden h-full items-center gap-8 text-sm md:flex">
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

/** Below 768px: a menu button that opens the nav in a sheet from the right. */
export function MobileNav() {
  return (
    <Suspense fallback={<MobileNavSheet pathname={null} />}>
      <CurrentMobileNav />
    </Suspense>
  );
}

function CurrentMobileNav() {
  return <MobileNavSheet pathname={usePathname()} />;
}

function MobileNavSheet({ pathname }: { pathname: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="ghost" size="icon" className="-mr-4 size-11 focus-visible:-outline-offset-2 md:hidden" aria-label="Open menu" />}>
        <MenuIcon aria-hidden />
      </SheetTrigger>
      <SheetContent side="right" className="gap-0">
        <SheetHeader className="h-14 justify-center border-b py-0">
          <SheetTitle>Menu</SheetTitle>
        </SheetHeader>
        <nav aria-label="Main" className="flex flex-col p-2">
          {nav.map((item) => {
            const current = !!pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={current ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex h-11 items-center rounded-md px-2 text-base transition-colors duration-100 hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2",
                  current ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mx-4 border-t py-4">
          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-sm text-meta text-muted-foreground underline-offset-4 transition-colors duration-100 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            View the code on GitHub ↗
          </a>
        </div>
      </SheetContent>
    </Sheet>
  );
}
