import { describe, expect, it } from "vitest";
import { formatDetailFixture, parseDetailFixture, urlHash, type DetailFixture } from "./detail-fixture.js";

const fixture: DetailFixture = {
  title: "DevOps Engineer",
  url: "https://celtra.com/careers/openings/#op-708979-devops-engineer-",
  listedLocation: "Ljubljana, Slovenia",
  source: "anchor",
  fetchedAt: "2026-12-01T05:00:00.000Z",
  text: "About the role\n\nYou will run our cloud.\n=== not a marker ===",
};

describe("detail fixture", () => {
  it("round-trips through format and parse", () => {
    expect(parseDetailFixture(formatDetailFixture(fixture))).toEqual(fixture);
  });
  it("round-trips a missing listedLocation as null", () => {
    const f = { ...fixture, listedLocation: null };
    expect(parseDetailFixture(formatDetailFixture(f))).toEqual(f);
  });
  it("hashes urls to 10 stable hex characters", () => {
    expect(urlHash(fixture.url)).toMatch(/^[0-9a-f]{10}$/);
    expect(urlHash(fixture.url)).toBe(urlHash(fixture.url));
    expect(urlHash(fixture.url)).not.toBe(urlHash(fixture.url + "x"));
  });
  it("rejects a file without a TEXT section", () => {
    expect(() => parseDetailFixture("# title: x\nhello")).toThrow();
  });
});
