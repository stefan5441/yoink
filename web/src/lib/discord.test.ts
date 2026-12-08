import { describe, expect, it } from "vitest";
import { DISCORD_LIMITS, discordMessage, embedLength, truncate } from "./discord";

describe("truncate", () => {
  it("keeps short text and cuts long text with an ellipsis, within the limit", () => {
    expect(truncate("abc", 3)).toBe("abc");
    expect(truncate("abcdef", 4)).toBe("abc…");
    expect(Array.from(truncate("x".repeat(5000), 1024))).toHaveLength(1024);
  });

  it("doesn't split an emoji", () => {
    expect(truncate("😀😀😀", 2)).toBe("😀…");
  });
});

describe("discordMessage", () => {
  it("has the subject, topic and every filled field in form order, message as the description", () => {
    const msg = discordMessage(
      {
        topic: "remove",
        subject: "yoink · Remove my company · Acme",
        company: "Acme",
        name: "Ana Novak",
        role: "CTO",
        work_email: "ana@acme.si",
        linkedin: "",
        message: "Please remove us.",
        ip: "1.2.3.4",
        user_agent: "Mozilla",
        referrer: "https://yoink-jobs.netlify.app/contact",
        "bot-field": "",
      },
      { formName: "contact", createdAt: "2026-12-08T10:00:00.000Z" },
    );
    const [e] = msg.embeds;
    expect(e.title).toBe("yoink · Remove my company · Acme");
    expect(e.description).toBe("Please remove us.");
    expect(e.fields.map((f) => [f.name, f.value])).toEqual([
      ["Topic", "Remove my company"],
      ["Company", "Acme"],
      ["Your name", "Ana Novak"],
      ["Your role", "CTO"],
      ["Work email", "ana@acme.si"],
    ]);
    expect(e.timestamp).toBe("2026-12-08T10:00:00.000Z");
    expect(msg.allowed_mentions).toEqual({ parse: [] });
  });

  it("never includes IP, user agent, referrer or the honeypot", () => {
    const text = JSON.stringify(discordMessage({ topic: "other", message: "hi", ip: "1.2.3.4", user_agent: "UA", referrer: "R", "bot-field": "x" }));
    for (const s of ["1.2.3.4", "UA", '"R"', "bot-field"]) expect(text).not.toContain(s);
  });

  it("shows problem types by their label and falls back to a title without a subject", () => {
    const [e] = discordMessage({ topic: "problem", company: "Acme", problem_type: "wrong_details", message: "x" }).embeds;
    expect(e.title).toBe("yoink · Report a problem");
    expect(e.fields).toContainEqual(expect.objectContaining({ name: "Problem", value: "Wrong job details" }));
  });

  it("keeps fields from another topic, and copes with an unknown topic", () => {
    const [e] = discordMessage({ topic: "weird", careers_url: "https://acme.si/jobs" }).embeds;
    expect(e.fields).toEqual([
      expect.objectContaining({ name: "Topic", value: "weird" }),
      expect.objectContaining({ name: "Careers page URL", value: "https://acme.si/jobs" }),
    ]);
  });

  it("stays within Discord's limits for huge input", () => {
    const huge = "x".repeat(10_000);
    const [e] = discordMessage({
      topic: "remove",
      subject: huge,
      company: huge,
      name: huge,
      role: huge,
      work_email: huge,
      linkedin: huge,
      message: huge,
    }).embeds;
    expect(Array.from(e.title).length).toBeLessThanOrEqual(DISCORD_LIMITS.title);
    expect(e.fields.length).toBeLessThanOrEqual(DISCORD_LIMITS.fields);
    for (const f of e.fields) expect(Array.from(f.value).length).toBeLessThanOrEqual(DISCORD_LIMITS.fieldValue);
    expect(Array.from(e.description ?? "").length).toBeLessThanOrEqual(DISCORD_LIMITS.description);
    expect(embedLength(e)).toBeLessThanOrEqual(DISCORD_LIMITS.total);
  });

  it("stays within the 6000 total when every field is filled", () => {
    const huge = "y".repeat(2000);
    const data = Object.fromEntries(
      ["subject", "company", "name", "role", "work_email", "linkedin", "careers_url", "problem_type", "link", "email", "message"].map((k) => [k, huge]),
    );
    const [e] = discordMessage({ ...data, topic: "unknown" }).embeds;
    expect(embedLength(e)).toBeLessThanOrEqual(DISCORD_LIMITS.total);
    expect(e.fields[0].name).toBe("Topic");
  });
});
