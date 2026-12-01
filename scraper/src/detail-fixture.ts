// The detail fixture: the ad text the detail stage read for one job, as a
// readable text file at fixtures/detail/<slug>/<short hash of the url>.txt.
//
//   # title: DevOps Engineer
//   # url: https://celtra.com/careers/openings/#op-708979-devops-engineer-
//   # listedLocation: Ljubljana, Slovenia
//   # source: anchor
//   # fetchedAt: 2026-12-01T05:00:00.000Z
//   === TEXT ===
//   ...ad text...

import { createHash } from "node:crypto";
import path from "node:path";
import { detailFixtureDir } from "./config.js";
import { TEXT_MARK } from "./list-fixture.js";

export type AdSource = "page" | "anchor" | "pdf";

export type DetailFixture = {
  title: string;
  url: string;
  listedLocation: string | null;
  source: AdSource;
  fetchedAt: string;
  text: string;
};

/** First 10 hex characters of sha256(url): stable, short and file-name safe. */
export function urlHash(url: string): string {
  return createHash("sha256").update(url).digest("hex").slice(0, 10);
}

export function detailFixturePath(slug: string, url: string): string {
  return path.join(detailFixtureDir(slug), `${urlHash(url)}.txt`);
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

export function formatDetailFixture(f: DetailFixture): string {
  return [
    `# title: ${oneLine(f.title)}`,
    `# url: ${f.url}`,
    `# listedLocation: ${f.listedLocation ? oneLine(f.listedLocation) : ""}`,
    `# source: ${f.source}`,
    `# fetchedAt: ${f.fetchedAt}`,
    TEXT_MARK,
    f.text,
    "",
  ].join("\n");
}

export function parseDetailFixture(raw: string): DetailFixture {
  const textAt = raw.indexOf(TEXT_MARK);
  if (textAt < 0) throw new Error("detail fixture is missing its TEXT section");
  const header = Object.fromEntries(
    raw
      .slice(0, textAt)
      .split("\n")
      .map((l) => l.match(/^# (\w+):(.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2].trim()]),
  );
  const source = header.source as AdSource;
  if (!["page", "anchor", "pdf"].includes(source)) throw new Error(`detail fixture has unknown source "${header.source}"`);
  return {
    title: header.title ?? "",
    url: header.url ?? "",
    listedLocation: header.listedLocation || null,
    source,
    fetchedAt: header.fetchedAt ?? "",
    text: raw.slice(textAt + TEXT_MARK.length).trim(),
  };
}
