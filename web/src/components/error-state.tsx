"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** One calm line and a retry button; the error itself only goes to the console, never on the page. */
export function ErrorState({ error, retry, what }: { error: unknown; retry: () => void; what: string }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div role="alert" className="flex flex-col items-center gap-4 border-y px-3 py-12 text-center">
      <p className="text-sm text-subtle-foreground">Couldn&apos;t load {what}. Try again in a minute.</p>
      <Button variant="outline" onClick={() => retry()}>
        Retry
      </Button>
    </div>
  );
}
