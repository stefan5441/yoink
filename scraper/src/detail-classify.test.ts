import { describe, expect, it } from "vitest";
import { NO_AD_TEXT, classifyPrompt } from "./detail-classify.js";

describe("classifyPrompt", () => {
  it("sends the title, listed location and ad text", () => {
    const p = classifyPrompt({ title: "Backend Developer", listedLocation: "Ljubljana", adText: "We use Java." });
    expect(p).toBe("TITLE: Backend Developer\nLISTED LOCATION: Ljubljana\n\n=== AD TEXT ===\nWe use Java.");
  });

  it("classifies from the title and listed location alone when there is no ad text (detail FAILED)", () => {
    const p = classifyPrompt({ title: "Backend Developer", listedLocation: null, adText: null });
    expect(p).toBe(`TITLE: Backend Developer\nLISTED LOCATION: \n\n=== AD TEXT ===\n${NO_AD_TEXT}`);
  });
});

describe("classifyPrompt cap", () => {
  it("cuts a long ad to 40,000 chars", () => {
    const p = classifyPrompt({ title: "Dev", listedLocation: null, adText: "y".repeat(100_000) });
    const ad = p.slice(p.indexOf("=== AD TEXT ===\n") + "=== AD TEXT ===\n".length);
    expect(ad.length).toBe(40_000);
  });
});
