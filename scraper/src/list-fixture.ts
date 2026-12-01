// The list-page fixture: what the list stage saw on a careers page (main
// content text plus links, without nav or footer), as a readable text file.
//
//   # slug: celtra
//   # url: https://celtra.com/careers/openings/
//   # fetchedAt: 2026-12-01T05:00:00.000Z
//   === TEXT ===
//   ...page text, with "--- page 2: <url> ---" / "--- embedded frame: <url> ---" markers...
//   === LINKS ===
//   link text | https://...

export type Link = { text: string; url: string };

export type ListFixture = {
  slug: string;
  url: string;
  fetchedAt: string;
  text: string;
  links: Link[];
};

export const TEXT_MARK = "=== TEXT ===";
export const LINKS_MARK = "=== LINKS ===";

export function formatLinks(links: readonly Link[]): string[] {
  return links.map((l) => `${l.text} | ${l.url}`);
}

export function formatListFixture(f: ListFixture): string {
  return [
    `# slug: ${f.slug}`,
    `# url: ${f.url}`,
    `# fetchedAt: ${f.fetchedAt}`,
    TEXT_MARK,
    f.text,
    LINKS_MARK,
    ...formatLinks(f.links),
    "",
  ].join("\n");
}

export function parseListFixture(raw: string): ListFixture {
  const textAt = raw.indexOf(TEXT_MARK);
  const linksAt = raw.lastIndexOf(LINKS_MARK);
  if (textAt < 0 || linksAt < textAt) throw new Error("fixture is missing its TEXT or LINKS section");
  const header = Object.fromEntries(
    raw
      .slice(0, textAt)
      .split("\n")
      .map((l) => l.match(/^# (\w+): (.*)$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2].trim()]),
  );
  const links = raw
    .slice(linksAt + LINKS_MARK.length)
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => {
      // Not trimmed first: a link with empty text is written as " | url".
      const i = l.lastIndexOf(" | ");
      return i < 0 ? { text: "", url: l } : { text: l.slice(0, i).trim(), url: l.slice(i + 3).trim() };
    });
  return {
    slug: header.slug ?? "",
    url: header.url ?? "",
    fetchedAt: header.fetchedAt ?? "",
    text: raw.slice(textAt + TEXT_MARK.length, linksAt).trim(),
    links,
  };
}
