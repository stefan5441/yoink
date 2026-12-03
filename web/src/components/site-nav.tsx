"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/", label: "Jobs" },
  { href: "/companies", label: "Companies" },
  { href: "/about", label: "About" },
] as const;

/** The pathname is per request, so the links render first without a current page, then stream in. */
export function SiteNav() {
  return (
    <Suspense fallback={<NavLinks pathname={null} />}>
      <CurrentNavLinks />
    </Suspense>
  );
}

function CurrentNavLinks() {
  return <NavLinks pathname={usePathname()} />;
}

function NavLinks({ pathname }: { pathname: string | null }) {
  return (
    <nav aria-label="Main" className="flex items-center gap-4 text-sm">
      {nav.map((item) => {
        const current = item.href === "/" ? pathname === "/" : !!pathname?.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "rounded-md py-2 transition-colors duration-100 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2",
              current ? "font-medium text-foreground" : "text-subtle-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
