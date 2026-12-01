import { describe, expect, it } from "vitest";
import { isListedOutsideSlovenia } from "./location-skip.js";

describe("isListedOutsideSlovenia", () => {
  it.each([
    // skipped: a foreign place and nothing Slovenian
    ["Based in Toronto", true],
    ["Serbia", true],
    ["Serbia Belgrade", true],
    ["Czech Republic Brno", true],
    ["New York, United States", true],
    ["Kuala Lumpur", true],
    ["Remote, US", true],
    ["Zagreb, Hrvaška", true],
    ["Beograd, Srbija", true],
    // kept: Slovenian, EU-wide, several places, or unclear
    ["Ljubljana, Slovenia", false],
    ["Ljubljana • Barcelona, Spain", false],
    ["Ljubljana Maribor Belgrade Zagreb Amsterdam Brno Hannover", false],
    ["Remote", false],
    ["Remote (EU)", false],
    ["Hybrid", false],
    ["Any office location", false],
    ["Czech Republic Any office location", false],
    ["Nova Gorica", false],
    ["Remote, SI", false],
    ["Šempeter pri Gorici", false],
    ["Smallville", false],
    ["", false],
    [null, false],
  ])("%j -> %s", (location, expected) => {
    expect(isListedOutsideSlovenia(location)).toBe(expected);
  });
});
