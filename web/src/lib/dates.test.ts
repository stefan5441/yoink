import { describe, expect, it } from "vitest";
import { checkedLabel, dateBucket, daysAgo, firstSeenLabel, groupByDate, lastRunLabel } from "./dates";

// Ljubljana is UTC+1 in winter.
const now = new Date("2026-12-02T10:00:00Z");

describe("daysAgo", () => {
  it("counts calendar days in Ljubljana, not 24-hour periods", () => {
    expect(daysAgo(new Date("2026-12-01T22:59:00Z"), now)).toBe(1); // 23:59 on Dec 1 local
    expect(daysAgo(new Date("2026-12-01T23:00:00Z"), now)).toBe(0); // 00:00 on Dec 2 local
  });

  it("is never negative", () => {
    expect(daysAgo(new Date("2026-12-03T10:00:00Z"), now)).toBe(0);
  });
});

describe("firstSeenLabel", () => {
  it("says today, yesterday, then N days ago", () => {
    expect(firstSeenLabel(new Date("2026-12-02T06:00:00Z"), now)).toBe("first seen today");
    expect(firstSeenLabel(new Date("2026-12-01T06:00:00Z"), now)).toBe("first seen yesterday");
    expect(firstSeenLabel(new Date("2026-11-29T06:00:00Z"), now)).toBe("first seen 3 days ago");
  });
});

describe("dateBucket / groupByDate", () => {
  it("puts 0 days in Today, 1–6 in This week, 7+ in Older", () => {
    expect(dateBucket(new Date("2026-12-02T00:00:00Z"), now)).toBe("today");
    expect(dateBucket(new Date("2026-12-01T12:00:00Z"), now)).toBe("week");
    expect(dateBucket(new Date("2026-11-26T12:00:00Z"), now)).toBe("week");
    expect(dateBucket(new Date("2026-11-25T12:00:00Z"), now)).toBe("older");
  });

  it("keeps order and leaves out empty sections", () => {
    const jobs = [
      { id: 1, firstSeenAt: new Date("2026-12-02T05:00:00Z") },
      { id: 2, firstSeenAt: new Date("2026-12-02T04:00:00Z") },
      { id: 3, firstSeenAt: new Date("2026-10-01T04:00:00Z") },
    ];
    expect(groupByDate(jobs, now).map((s) => [s.label, s.jobs.map((j) => j.id)])).toEqual([
      ["Today", [1, 2]],
      ["Older", [3]],
    ]);
  });
});

describe("lastRunLabel", () => {
  it("says today or yesterday with Ljubljana time, then a date", () => {
    expect(lastRunLabel(new Date("2026-12-02T04:12:00Z"), now)).toBe("today 05:12");
    expect(lastRunLabel(new Date("2026-12-01T04:12:00Z"), now)).toBe("yesterday 05:12");
    expect(lastRunLabel(new Date("2026-11-28T23:05:00Z"), now)).toBe("29 Nov 00:05");
  });
});

describe("checkedLabel", () => {
  it("says today, yesterday, N days ago, or not checked yet", () => {
    expect(checkedLabel(new Date("2026-12-02T04:00:00Z"), now)).toBe("checked today");
    expect(checkedLabel(new Date("2026-12-01T04:00:00Z"), now)).toBe("checked yesterday");
    expect(checkedLabel(new Date("2026-11-28T04:00:00Z"), now)).toBe("checked 4 days ago");
    expect(checkedLabel(null, now)).toBe("not checked yet");
  });
});
