// List stage step 7 (design.md): a job whose listedLocation is clearly outside
// Slovenia is skipped (no detail fetch). "Clearly" means the text names a
// foreign country, a well-known foreign city or a region without Slovenia
// (APAC, LATAM, North America), and nothing in it points to
// Slovenia, the EU or several locations. Anything unclear is kept: a wasted
// detail fetch is cheaper than a missed job. EU-wide listings are kept too:
// they are shown only if the ad itself names Slovenia, which only the detail
// stage can tell.

const SLOVENIAN_PLACES = [
  "slovenia", "slovenija", "slovenien", "slowenien", "ljubljana", "ljubljani", "maribor", "mariboru",
  "celje", "celju", "kranj", "kranju", "koper", "kopru", "velenje", "novo mesto", "ptuj", "nova gorica",
  "murska sobota", "kamnik", "domžale", "škofja loka", "jesenice", "trbovlje", "izola", "piran",
  "portorož", "postojna", "slovenj gradec", "krško", "brežice", "ajdovščina", "vrhnika", "logatec",
  "kočevje", "grosuplje", "šempeter", "sežana", "idrija", "tolmin", "bled", "radovljica", "žalec",
  "litija", "ravne na koroškem", "lendava", "ormož", "medvode", "trzin", "črnomelj", "zagorje",
  "slovenska bistrica", "slovenske konjice", "šentjur", "rogaška slatina", "žiri", "škofljica", "ig",
];

// Several or EU-wide locations: kept, the ad decides.
const BROAD = [
  "eu", "europe", "european union", "evropa", "evropska unija", "emea", "cee", "multiple", "various",
  "any office", "all offices", "anywhere", "worldwide", "global", "več lokacij", "vse lokacije",
];

const FOREIGN_EXTRA = [
  "usa", "us", "u.s.", "u.s.a.", "uk", "u.k.", "uae", "czech republic", "great britain", "england",
  "scotland", "hong kong", "macau", "holland", "the netherlands", "bosnia", "republic of korea",
];

// World regions without Slovenia. EMEA and EU are in BROAD instead.
const FOREIGN_REGIONS = [
  "apac", "asia pacific", "asia-pacific", "latam", "latin america", "north america", "noram",
];

const FOREIGN_CITIES = [
  "new york", "new york city", "nyc", "san francisco", "los angeles", "chicago", "austin", "dallas",
  "boston", "seattle", "miami", "denver", "atlanta", "toronto", "montreal", "vancouver", "mexico city",
  "são paulo", "sao paulo", "buenos aires", "london", "manchester", "dublin", "paris", "montpellier",
  "lyon", "brussels", "amsterdam", "rotterdam", "berlin", "munich", "münchen", "hamburg", "frankfurt",
  "hannover", "cologne", "vienna", "wien", "graz", "klagenfurt", "zurich", "zürich", "geneva", "milan",
  "milano", "rome", "trieste", "madrid", "barcelona", "lisbon", "porto", "stockholm", "copenhagen",
  "oslo", "helsinki", "warsaw", "kraków", "krakow", "wrocław", "wroclaw", "prague", "praha", "brno",
  "bratislava", "budapest", "bucharest", "cluj", "sofia", "zagreb", "split", "rijeka", "belgrade",
  "beograd", "novi sad", "niš", "sarajevo", "skopje", "podgorica", "athens", "istanbul", "tel aviv",
  "netanya", "dubai", "gurugram", "bangalore", "bengaluru", "pune", "hyderabad", "mumbai", "delhi",
  "singapore", "kuala lumpur", "ho chi minh city", "hanoi", "bangkok", "jakarta", "manila", "shenzhen",
  "shanghai", "beijing", "tokyo", "seoul", "sydney", "melbourne",
];

// ISO codes that aren't countries.
const NOT_COUNTRIES = new Set(["EU", "EZ", "UN", "QO", "ZZ", "XA", "XB"]);

function countryNames(): string[] {
  const names: string[] = [];
  const displays = [
    new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }),
    new Intl.DisplayNames(["en"], { type: "region", style: "short", fallback: "none" }),
    new Intl.DisplayNames(["sl"], { type: "region", fallback: "none" }),
  ];
  const A = "A".charCodeAt(0);
  for (let i = 0; i < 26; i++) {
    for (let j = 0; j < 26; j++) {
      const code = String.fromCharCode(A + i, A + j);
      if (code === "SI" || NOT_COUNTRIES.has(code)) continue;
      for (const d of displays) {
        const name = d.of(code);
        if (name && name !== code) names.push(name);
      }
    }
  }
  return names;
}

const normalize = (s: string) => s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function wordsRegex(terms: readonly string[]): RegExp {
  const alts = [...new Set(terms.map(normalize))].sort((a, b) => b.length - a.length).map(escape);
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alts.join("|")})(?![\\p{L}\\p{N}])`, "u");
}

const SLOVENIA_RE = wordsRegex([...SLOVENIAN_PLACES, ...BROAD]);
const FOREIGN_RE = wordsRegex([...countryNames(), ...FOREIGN_EXTRA, ...FOREIGN_REGIONS, ...FOREIGN_CITIES]);

/** True only when listedLocation names a foreign place and nothing Slovenian or EU-wide. */
export function isListedOutsideSlovenia(listedLocation: string | null | undefined): boolean {
  if (!listedLocation?.trim()) return false;
  // "SI" as a country code only when written in capitals.
  if (/(?<![\p{L}\p{N}])SI(?![\p{L}\p{N}])/u.test(listedLocation)) return false;
  const text = normalize(listedLocation);
  if (SLOVENIA_RE.test(text)) return false;
  return FOREIGN_RE.test(text);
}
