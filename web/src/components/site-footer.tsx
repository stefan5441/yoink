import { GITHUB_URL } from "@/components/github";

/** A thin footer at the end of every page's scroll area. */
export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-4 text-meta text-muted-foreground">
        <p>yoink is a free, open source side project.</p>
        <a
          href={GITHUB_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-sm underline-offset-4 transition-colors duration-100 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          View the code on GitHub ↗
        </a>
      </div>
    </footer>
  );
}
