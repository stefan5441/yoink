// One-off: re-compute stored fingerprints after the fingerprint change (a
// job-specific URL no longer includes the listed location). Pure; the CLI is
// refingerprint.ts.
//
// Whether a row's URL counted as job-specific is read back from its stored
// fingerprint: the old formula is tried with and without the URL.

import { createHash } from "node:crypto";
import { jobFingerprint, jobKey, normalizeUrl } from "./fingerprint.js";

/** The fingerprint formula before the change: the location was always included. */
export function legacyFingerprint(slug: string, title: string, listedLocation: string | null, specificUrl: string | null): string {
  const input = [slug, jobKey(title, listedLocation), specificUrl ?? ""].join("\n");
  return createHash("sha256").update(input).digest("hex").slice(0, 32);
}

export type RefingerprintRow = {
  id: number;
  fingerprint: string;
  title: string;
  url: string;
  listedLocation: string | null;
  status: "OPEN" | "STALE" | "CLOSED";
  lastSeenAt: Date;
};

export type RefingerprintPlan = {
  updates: { id: number; fingerprint: string }[];
  unchanged: number;
  /** Rows whose stored fingerprint matches neither old variant; left alone. */
  unmatched: number[];
  /** Open rows left on their old fingerprint because a more recently seen open row gets the same new one. */
  collisions: number[];
};

/** Plans the new fingerprints for every row of one company. */
export function planRefingerprint(slug: string, rows: readonly RefingerprintRow[]): RefingerprintPlan {
  const plan: RefingerprintPlan = { updates: [], unchanged: 0, unmatched: [], collisions: [] };
  const proposed: { row: RefingerprintRow; fingerprint: string }[] = [];
  for (const row of rows) {
    const url = normalizeUrl(row.url);
    if (
      row.fingerprint === legacyFingerprint(slug, row.title, row.listedLocation, null) || // same formula as before
      row.fingerprint === jobFingerprint(slug, row.title, row.listedLocation, url) // already re-fingerprinted
    ) {
      plan.unchanged++;
    } else if (row.fingerprint === legacyFingerprint(slug, row.title, row.listedLocation, url)) {
      proposed.push({ row, fingerprint: jobFingerprint(slug, row.title, row.listedLocation, url) });
    } else {
      plan.unmatched.push(row.id);
    }
  }

  // Open rows that would share a fingerprint: only the most recently seen one moves.
  const isOpen = (r: RefingerprintRow) => r.status !== "CLOSED";
  const newFp = new Map(proposed.map((p) => [p.row.id, p.fingerprint]));
  const taken = new Set<string>();
  const losers = new Set<number>();
  const open = rows
    .filter(isOpen)
    .sort((a, b) => b.lastSeenAt.getTime() - a.lastSeenAt.getTime() || b.id - a.id);
  for (const r of open) {
    const fp = newFp.get(r.id) ?? r.fingerprint;
    if (!taken.has(fp)) taken.add(fp);
    else if (newFp.has(r.id)) losers.add(r.id);
  }

  for (const p of proposed) {
    if (losers.has(p.row.id)) plan.collisions.push(p.row.id);
    else if (p.fingerprint !== p.row.fingerprint) plan.updates.push({ id: p.row.id, fingerprint: p.fingerprint });
  }
  return plan;
}
