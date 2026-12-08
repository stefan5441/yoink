import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PROBLEM_TYPES, TOPIC_FIELDS, TOPICS, contactBody, contactSubject, isFreeMailDomain, isTopic, normalizeUrl } from "./contact";

describe("isFreeMailDomain", () => {
  it("flags free mail providers, case-insensitively", () => {
    expect(isFreeMailDomain("ana@gmail.com")).toBe(true);
    expect(isFreeMailDomain("ana@Outlook.COM")).toBe(true);
    expect(isFreeMailDomain("ana@siol.net")).toBe(true);
  });

  it("flags country variants of big providers", () => {
    expect(isFreeMailDomain("ana@hotmail.co.uk")).toBe(true);
    expect(isFreeMailDomain("ana@yahoo.de")).toBe(true);
  });

  it("accepts company domains", () => {
    expect(isFreeMailDomain("ana@outfit7.com")).toBe(false);
    expect(isFreeMailDomain("ana@mail.acme.si")).toBe(false);
  });

  it("is false for incomplete input", () => {
    expect(isFreeMailDomain("ana")).toBe(false);
    expect(isFreeMailDomain("ana@")).toBe(false);
  });
});

describe("normalizeUrl", () => {
  it("adds https:// when the scheme is missing", () => {
    expect(normalizeUrl("acme.si/careers")).toBe("https://acme.si/careers");
    expect(normalizeUrl("  //acme.si ")).toBe("https://acme.si");
  });

  it("keeps URLs that have a scheme, and empty input", () => {
    expect(normalizeUrl("http://acme.si")).toBe("http://acme.si");
    expect(normalizeUrl("https://acme.si")).toBe("https://acme.si");
    expect(normalizeUrl("   ")).toBe("");
  });
});

describe("contactSubject", () => {
  it("names the topic and the company", () => {
    expect(contactSubject("remove", " Acme ")).toBe("yoink · Remove my company · Acme");
  });

  it("leaves the company out when missing or not part of the topic", () => {
    expect(contactSubject("problem", "")).toBe("yoink · Report a problem");
    expect(contactSubject("feedback", "Acme")).toBe("yoink · Feedback or feature idea");
  });
});

describe("contactBody", () => {
  it("sends the form name, honeypot, topic, subject and only this topic's fields", () => {
    const body = new URLSearchParams(
      contactBody("feedback", { message: " Nice site ", company: "Acme", work_email: "a@acme.si" }, ""),
    );
    expect(Object.fromEntries(body)).toEqual({
      "form-name": "contact",
      "bot-field": "",
      topic: "feedback",
      message: "Nice site",
      email: "",
      subject: "yoink · Feedback or feature idea",
    });
  });
});

describe("topics", () => {
  it("every topic has fields, and isTopic knows them all", () => {
    for (const t of TOPICS) {
      expect(isTopic(t.value)).toBe(true);
      expect(TOPIC_FIELDS[t.value].length).toBeGreaterThan(0);
    }
    expect(isTopic("nope")).toBe(false);
  });

  it("no topic repeats a field name", () => {
    for (const t of TOPICS) {
      const names = TOPIC_FIELDS[t.value].map((f) => f.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });
});

describe("public/__forms.html", () => {
  // Netlify only stores fields it saw in this static copy of the form at deploy time.
  const html = readFileSync(path.join(import.meta.dirname, "../../public/__forms.html"), "utf8");

  it("declares every field and option the form can send", () => {
    const names = new Set(["topic", "subject", "bot-field", ...TOPICS.flatMap((t) => TOPIC_FIELDS[t.value].map((f) => f.name))]);
    for (const name of names) expect(html).toContain(`name="${name}"`);
    for (const o of [...TOPICS, ...PROBLEM_TYPES]) expect(html).toContain(`<option value="${o.value}">`);
  });

  it("is a Netlify form named contact with the honeypot", () => {
    expect(html).toMatch(/<form name="contact" data-netlify="true" netlify-honeypot="bot-field"/);
  });
});
