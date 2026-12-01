import { describe, expect, it } from "vitest";
import { formatListFixture, parseListFixture, type ListFixture } from "./list-fixture.js";

const fixture: ListFixture = {
  slug: "acme",
  url: "https://acme.si/careers",
  fetchedAt: "2026-12-01T05:00:00.000Z",
  text: "Open positions\n\nFrontend Developer\nLjubljana\n\n--- page 2: https://acme.si/careers?page=2 ---\nQA Engineer",
  links: [
    { text: "Frontend Developer", url: "https://acme.si/jobs/1" },
    { text: "Apply | now", url: "https://acme.si/jobs/2#apply" },
    { text: "", url: "https://acme.si/jobs/3" },
  ],
};

describe("list fixture", () => {
  it("round-trips through format and parse", () => {
    expect(parseListFixture(formatListFixture(fixture))).toEqual(fixture);
  });

  it("splits link text from the url at the last separator", () => {
    const parsed = parseListFixture(formatListFixture(fixture));
    expect(parsed.links[1]).toEqual({ text: "Apply | now", url: "https://acme.si/jobs/2#apply" });
  });

  it("rejects a file without sections", () => {
    expect(() => parseListFixture("# slug: acme\nhello")).toThrow();
  });
});
