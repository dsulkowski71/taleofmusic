/**
 * Reading artist credits from tracklist text. Pure functions.
 *
 * "A x B"            → A, B (main)
 * "A vs. B", "A, B"  → A, B (main)
 * "A feat. B"        → A (main), B (featured)
 * "A & B"            → one name ("Above & Beyond" is a duo) — never split on "&"
 * version "C Remix"  → C (remixer)
 */

export type CreditRole = "main" | "featured" | "remixer";
export type Credit = { name: string; role: CreditRole };

const FEATURING = /\s+(?:feat\.?|ft\.?|featuring)\s+/i;
const MAIN_SEPARATORS = /\s+(?:x|vs\.?|versus)\s+|\s*,\s*/i;
const REMIX_KIND =
  /\s+(remix|edit|re-?edit|rework|bootleg|flip|vip mix|vip|remake|refix|mashup|dub)$/i;
/** Version names that are not people ("Extended Mix", "Radio Edit"…). */
const GENERIC_VERSION_WORDS = new Set([
  "extended",
  "original",
  "radio",
  "club",
  "festival",
  "instrumental",
  "acapella",
  "a cappella",
  "vocal",
  "dub",
  "short",
  "long",
  "live",
  "special",
  "intro",
  "outro",
  "clean",
  "explicit",
  "pro",
  "my",
  "official",
  "",
]);

const tidy = (value: string) =>
  value
    .replace(/\s+/g, " ")
    .replace(/^[\s,;]+|[\s,;]+$/g, "")
    .trim();

function splitMain(text: string): string[] {
  return text.split(MAIN_SEPARATORS).map(tidy).filter(Boolean);
}

/**
 * Splits an artist string into credits. `isKnownArtist` lets the caller keep a whole string
 * that already exists as an artist (e.g. "Da Tweekaz x Refuzion" saved as one name).
 */
export function parseArtistCredits(
  artistText: string,
  isKnownArtist: (name: string) => boolean = () => false,
): Credit[] {
  const text = tidy(artistText);
  if (!text) return [];
  if (isKnownArtist(text)) return [{ name: text, role: "main" }];

  const [mainPart = "", ...featuredParts] = text.split(FEATURING);
  const credits: Credit[] = [];
  for (const name of splitMain(mainPart)) credits.push({ name, role: "main" });
  for (const part of featuredParts) {
    for (const name of splitMain(part)) credits.push({ name, role: "featured" });
  }
  return dedupe(credits);
}

/** "Someone Remix" → [{Someone, remixer}]; "Extended Mix" → []. */
export function parseRemixCredits(version: string | null | undefined): Credit[] {
  const text = tidy(version ?? "");
  const match = REMIX_KIND.exec(text);
  if (!match) return [];
  const who = tidy(text.slice(0, match.index));
  if (GENERIC_VERSION_WORDS.has(who.toLowerCase())) return [];
  // "Someone's Remix" → "Someone"
  const names = splitMain(who.replace(/['’]s$/i, "")).filter(
    (name) => !GENERIC_VERSION_WORDS.has(name.toLowerCase()),
  );
  return dedupe(names.map((name) => ({ name, role: "remixer" as const })));
}

function dedupe(credits: Credit[]): Credit[] {
  const seen = new Set<string>();
  return credits.filter((credit) => {
    const key = `${credit.role}:${credit.name.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
