import { describe, expect, it } from "vitest";
import { normalizeForHash, pageHash } from "./page-hash.js";

const links = [{ text: "Frontend Developer", url: "https://acme.si/jobs/1" }];

describe("normalizeForHash", () => {
  it("strips English relative dates", () => {
    for (const s of ["Posted 3 days ago", "30+ days ago", "an hour ago", "posted today", "Yesterday", "updated a month ago"]) {
      expect(normalizeForHash(`Dev ${s} Ljubljana`)).toBe("Dev Ljubljana");
    }
  });

  it("strips Slovenian relative dates", () => {
    for (const s of ["pred 3 dnevi", "Objavljeno pred enim tednom", "pred 2 mesecema", "pred 5 urami", "danes", "včeraj"]) {
      expect(normalizeForHash(`Razvijalec ${s} Ljubljana`)).toBe("Razvijalec Ljubljana");
    }
  });

  it("strips clock times", () => {
    expect(normalizeForHash("Last update: 21:10:34 45 open positions")).toBe("Last update: 45 open positions");
    expect(normalizeForHash("Updated 9:05 pm")).toBe("Updated");
  });

  it("keeps words that only contain those words", () => {
    expect(normalizeForHash("Todays weekday Ago")).toBe("Todays weekday Ago");
  });
});

describe("pageHash", () => {
  it("ignores whitespace and relative dates", () => {
    expect(pageHash("Dev\n\n  Ljubljana  · 2 days ago", links)).toBe(pageHash("Dev Ljubljana · 5 days ago", links));
  });

  it("changes when a job or link changes", () => {
    const h = pageHash("Dev Ljubljana", links);
    expect(pageHash("Dev Maribor", links)).not.toBe(h);
    expect(pageHash("Dev Ljubljana", [{ text: "Frontend Developer", url: "https://acme.si/jobs/2" }])).not.toBe(h);
  });
});
