import { describe, expect, it } from "vitest";
import { MAX_LLM_TEXT_CHARS, capText } from "./text-cap.js";

describe("capText", () => {
  it("leaves short text alone", () => {
    expect(capText("hello")).toEqual({ text: "hello", truncated: false, originalLength: 5, limit: 60_000 });
  });

  it("leaves text of exactly 60,000 chars alone", () => {
    const text = "a".repeat(60_000);
    const cap = capText(text);
    expect(cap.truncated).toBe(false);
    expect(cap.text).toBe(text);
  });

  it("cuts longer text to 60,000 chars, keeping the start", () => {
    const text = "START" + "x".repeat(200_000);
    const cap = capText(text);
    expect(cap.truncated).toBe(true);
    expect(cap.text.length).toBe(MAX_LLM_TEXT_CHARS);
    expect(cap.text.startsWith("START")).toBe(true);
    expect(cap.originalLength).toBe(200_005);
  });

  it("never allows more than 60,000, even when asked for more", () => {
    expect(capText("x".repeat(100_000), 90_000).text.length).toBe(60_000);
  });

  it("honours a stricter limit", () => {
    expect(capText("x".repeat(100_000), 40_000).text.length).toBe(40_000);
  });
});
