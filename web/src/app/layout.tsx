import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { ThemeToggle } from "@/components/theme-toggle";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin", "latin-ext"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "yoink — IT and design jobs in Slovenia", template: "%s · yoink" },
  description:
    "IT and design jobs in Slovenia, read daily from the careers pages of Slovenian tech companies.",
};

const nav = [
  { href: "/", label: "Jobs" },
  { href: "/companies", label: "Companies" },
  { href: "/about", label: "About" },
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <header className="border-b">
            <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4">
              <Link href="/" className="font-semibold tracking-tight">
                yoink
              </Link>
              <nav className="flex items-center gap-4 text-sm text-muted-foreground">
                {nav.map((item) => (
                  <Link key={item.href} href={item.href} className="hover:text-foreground">
                    {item.label}
                  </Link>
                ))}
              </nav>
              <div className="ml-auto">
                <ThemeToggle />
              </div>
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
        </ThemeProvider>
      </body>
    </html>
  );
}
