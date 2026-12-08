import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Suspense } from "react";
import { LastRun } from "@/components/last-run";
import { SiteNav, Wordmark } from "@/components/site-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: "yoink · Open IT jobs in Slovenia, from company careers pages", template: "%s · yoink" },
  description: "Every open job in Slovenia at IT companies hiring here, read daily from their own careers pages.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geistSans.variable} depth h-full antialiased`}>
      <body className="flex flex-col h-dvh overflow-hidden">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <header className="z-40 h-14 shrink-0 border-b bg-card shadow-[var(--control-shadow,none)]">
            <div className="mx-auto flex h-full w-full max-w-[1120px] items-center gap-3 px-4 sm:gap-12">
              <Wordmark />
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
          <main className="flex-1 min-h-0 overflow-y-auto">
            <div className="mx-auto px-4 py-6 w-full max-w-[1120px]">{children}</div>
          </main>
        </ThemeProvider>
      </body>
    </html>
  );
}
