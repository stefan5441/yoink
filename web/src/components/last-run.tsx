import { io } from "next/cache";
import { lastRunLabel } from "@/lib/dates";
import { getLastRun } from "@/lib/jobs";

/** "Updated daily · last run: today 05:12", from the newest successful scrape run. */
export async function LastRun() {
  const last = await getLastRun();
  await io(); // "today" depends on the request time
  return (
    <span className="tabular-nums">
      Updated daily{last && <> · last run: {lastRunLabel(last, new Date())}</>}
    </span>
  );
}
