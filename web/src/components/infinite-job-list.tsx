"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { loadMoreJobs } from "@/app/jobs/actions";
import { JobList, SkeletonCards } from "@/components/job-list";
import { Button } from "@/components/ui/button";
import type { DateBucket } from "@/lib/dates";
import type { ListedJob } from "@/lib/job";

/**
 * The /jobs list, one page at a time: the next page loads about a screen before the end, and the
 * "Load more jobs" button below does the same by hand (and after an error). Section headers show totals.
 * Key it by the filter query, so new filters start again from the first page.
 */
export function InfiniteJobList({
  initialJobs,
  initialCursor,
  query,
  total,
  totals,
  now,
}: {
  initialJobs: ListedJob[];
  initialCursor: string | null;
  /** The filters as a query string, the same one the URL has. */
  query: string;
  total: number;
  totals: Record<DateBucket, number>;
  now: Date;
}) {
  const [jobs, setJobs] = useState(initialJobs);
  const [cursor, setCursor] = useState(initialCursor);
  const [failed, setFailed] = useState(false);
  const [loading, startTransition] = useTransition();
  // The cursor already asked for. Each cursor is loaded once: an observer for the old cursor can still fire
  // after the request finished but before React committed the next cursor.
  const requested = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const focusIndex = useRef<number | null>(null);

  const loadMore = useCallback(
    (moveFocus: boolean) => {
      if (!cursor || requested.current === cursor) return;
      requested.current = cursor;
      setFailed(false);
      startTransition(async () => {
        try {
          const page = await loadMoreJobs(query, cursor);
          startTransition(() => {
            if (moveFocus) focusIndex.current = jobs.length;
            setJobs((prev) => {
              const seen = new Set(prev.map((j) => j.id));
              return [...prev, ...page.jobs.filter((j) => !seen.has(j.id))];
            });
            setCursor(page.nextCursor);
          });
        } catch (error) {
          console.error(error);
          requested.current = null; // "Try again" asks for the same cursor
          startTransition(() => setFailed(true));
        }
      });
    },
    [cursor, query, jobs.length],
  );

  // A fresh observer per page: it reports right away, so a page that doesn't fill the screen loads the next.
  // The root is the scrolling <main> (the body doesn't scroll), so the margin can look one screen ahead.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !cursor || failed) return;
    const observer = new IntersectionObserver((entries) => entries[0]?.isIntersecting && loadMore(false), {
      root: scrollParent(sentinel),
      rootMargin: "0px 0px 100% 0px",
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [cursor, failed, loadMore]);

  // After "Load more jobs" was pressed, keyboard focus goes to the first new job.
  useEffect(() => {
    if (focusIndex.current === null) return;
    listRef.current?.querySelectorAll("a")[focusIndex.current]?.focus();
    focusIndex.current = null;
  }, [jobs]);

  return (
    <div>
      <div ref={listRef}>
        <JobList jobs={jobs} now={now} totals={totals} />
      </div>
      {loading && <SkeletonCards rows={3} className="pt-6" />}
      <p aria-live="polite" className="sr-only">
        {jobs.length > initialJobs.length && `Showing ${jobs.length} of ${total} jobs`}
      </p>
      {cursor ? (
        <div ref={sentinelRef} className="flex flex-col items-center gap-3 py-8 text-center">
          {failed && <p className="text-sm text-subtle-foreground">Couldn&apos;t load more jobs.</p>}
          <Button variant="outline" aria-busy={loading} onClick={() => loadMore(true)}>
            {failed ? "Try again" : "Load more jobs"}
          </Button>
        </div>
      ) : (
        jobs.length > initialJobs.length && (
          <p className="py-8 text-center text-meta text-muted-foreground">That&apos;s all {total} jobs.</p>
        )
      )}
    </div>
  );
}

/** The nearest ancestor that scrolls vertically, or null for the viewport. */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let node = el.parentElement; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return null;
}
