import { describe, expect, it } from "vitest";
import { listPrompt } from "./list-extract.js";
import { LINKS_MARK, TEXT_MARK } from "./list-fixture.js";

describe("listPrompt", () => {
  it("cuts page text to 60,000 chars and keeps the links", () => {
    const text = "Backend Developer\n" + "x".repeat(200_000);
    const p = listPrompt(
      { name: "Acme" },
      { slug: "acme", url: "https://acme.si/careers", fetchedAt: "", text, links: [{ text: "Backend Developer", url: "https://acme.si/jobs/1" }] },
    );
    const sent = p.slice(p.indexOf(TEXT_MARK) + TEXT_MARK.length + 1, p.indexOf("\n\n" + LINKS_MARK));
    expect(sent.length).toBe(60_000);
    expect(sent.startsWith("Backend Developer\n")).toBe(true);
    expect(p).toContain(`${LINKS_MARK}\nBackend Developer | https://acme.si/jobs/1`);
  });
});
