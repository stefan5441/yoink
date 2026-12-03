import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Geist } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { LastRun } from "@/components/last-run";
import { SiteNav } from "@/components/site-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: "yoink — IT and design jobs in Slovenia", template: "%s · yoink" },
  description:
    "IT and design jobs in Slovenia, read daily from the careers pages of Slovenian tech companies.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <header className="sticky top-0 z-40 h-14 border-b bg-background">
            <div className="mx-auto flex h-full w-full max-w-[1120px] items-center gap-6 px-4">
              <Link
                href="/"
                className="rounded-md text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                yoink
              </Link>
              <SiteNav />
              <div className="ml-auto flex items-center gap-3">
                <p className="hidden text-xs text-muted-foreground sm:block">
                  <Suspense fallback={<span>Updated daily</span>}>
                    <LastRun />
                  </Suspense>
                </p>
                <ThemeToggle />
              </div>
            </div>
          </header>
          <main className="mx-auto w-full max-w-[1120px] flex-1 px-4 py-6">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  );
}
