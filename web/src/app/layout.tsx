import type { Metadata, Viewport } from "next";
import { Wix_Madefor_Text } from "next/font/google";
import { ThemeProvider } from "next-themes";
import Script from "next/script";
import { Suspense } from "react";
import { GitHubLink } from "@/components/github";
import { LastRun } from "@/components/last-run";
import { SiteFooter } from "@/components/site-footer";
import { MobileNav, SiteNav, Wordmark } from "@/components/site-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const wixMadeforText = Wix_Madefor_Text({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

export const metadata: Metadata = {
  title: { default: "yoink · Open IT jobs in Slovenia, from company careers pages", template: "%s · yoink" },
  description: "Every open job in Slovenia at IT companies hiring here, read daily from their own careers pages.",
  metadataBase: new URL("https://yoink-jobs.netlify.app"),
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: { url: "/apple-touch-icon.png", sizes: "180x180" },
  },
  openGraph: { images: [{ url: "/icon-512.png", width: 512, height: 512 }] },
  twitter: { card: "summary", images: ["/icon-512.png"] },
};

export const viewport: Viewport = { themeColor: "#6C2BD9" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${wixMadeforText.variable} depth h-full antialiased`}>
      <body className="flex flex-col h-dvh overflow-hidden">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <header className="z-40 h-14 shrink-0 border-b bg-card shadow-[var(--control-shadow,none)]">
            <div className="mx-auto flex h-full w-full max-w-[1120px] items-center gap-3 px-4 md:gap-12">
              <Wordmark />
              <SiteNav />
              <div className="ml-auto flex items-center gap-1">
                <p className="mr-2 hidden text-xs text-muted-foreground lg:block">
                  <Suspense fallback={<span>Updated daily</span>}>
                    <LastRun />
                  </Suspense>
                </p>
                <GitHubLink />
                <ThemeToggle />
                <MobileNav />
              </div>
            </div>
          </header>
          <main className="flex flex-1 min-h-0 flex-col overflow-y-auto">
            <div className="mx-auto flex-1 px-4 py-6 w-full max-w-[1120px]">{children}</div>
            <SiteFooter />
          </main>
        </ThemeProvider>
        <Script
          src="/stats/script.js"
          data-website-id="e68d2012-f0a7-4913-93fc-64cbd91e601c"
          data-host-url="/stats"
          data-domains="yoink-jobs.netlify.app"
          strategy="afterInteractive"
        />
      </body>
    </html>
  );
}
