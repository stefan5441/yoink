import { describe, expect, it } from "vitest";
import { jobFingerprint, normalizeUrl } from "./fingerprint.js";
import { legacyFingerprint, planRefingerprint, type RefingerprintRow } from "./refingerprint-plan.js";

const day = (n: number) => new Date(Date.UTC(2026, 10, n));
let nextId = 1;

function row(over: Partial<RefingerprintRow> & { specific: boolean }): RefingerprintRow {
  const { specific, ...rest } = over;
  const base = { title: "Dev", url: "https://acme.si/careers/1", listedLocation: "Ljubljana", status: "OPEN" as const, lastSeenAt: day(1), ...rest };
  return {
    id: nextId++,
    fingerprint: legacyFingerprint("acme", base.title, base.listedLocation, specific ? normalizeUrl(base.url) : null),
    ...base,
  };
}

describe("planRefingerprint", () => {
  it("re-fingerprints rows whose URL was job-specific, open or closed", () => {
    const open = row({ specific: true });
    const closed = row({ specific: true, url: "https://acme.si/careers/2", status: "CLOSED" });
    const plan = planRefingerprint("acme", [open, closed]);
    expect(plan.updates).toEqual([
      { id: open.id, fingerprint: jobFingerprint("acme", "Dev", "Ljubljana", "acme.si/careers/1") },
      { id: closed.id, fingerprint: jobFingerprint("acme", "Dev", "Ljubljana", "acme.si/careers/2") },
    ]);
    expect(plan).toMatchObject({ unchanged: 0, unmatched: [], collisions: [] });
  });

  it("leaves rows without a job-specific URL as they are", () => {
    const plan = planRefingerprint("acme", [row({ specific: false, url: "https://acme.si/careers" })]);
    expect(plan).toMatchObject({ updates: [], unchanged: 1 });
  });

  it("is a no-op on rows that already have the new fingerprint", () => {
    const done = { ...row({ specific: true }), fingerprint: jobFingerprint("acme", "Dev", "Ljubljana", "acme.si/careers/1") };
    expect(planRefingerprint("acme", [done])).toMatchObject({ updates: [], unchanged: 1, unmatched: [] });
  });

  it("reports rows matching neither old formula", () => {
    const odd = { ...row({ specific: true }), fingerprint: "nope" };
    expect(planRefingerprint("acme", [odd])).toMatchObject({ updates: [], unmatched: [odd.id] });
  });

  it("moves only the most recently seen open row when two would collide", () => {
    const old = row({ specific: true, listedLocation: "Ljubljana", lastSeenAt: day(1) });
    const recent = row({ specific: true, listedLocation: "Ljubljana, Slovenia", lastSeenAt: day(2) });
    const plan = planRefingerprint("acme", [old, recent]);
    expect(plan.updates.map((u) => u.id)).toEqual([recent.id]);
    expect(plan.collisions).toEqual([old.id]);
  });

  it("lets closed rows share a new fingerprint with an open row", () => {
    const closed = row({ specific: true, status: "CLOSED", listedLocation: "Maribor" });
    const open = row({ specific: true });
    expect(planRefingerprint("acme", [closed, open]).updates).toHaveLength(2);
  });
});
