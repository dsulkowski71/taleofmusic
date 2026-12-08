/**
 * Artist credits that came out of tracklists with extra text around the name:
 * "GUEST MIX: SUPER8 & TAB: Ronski Speed", "[ 11:30 ] Simon O'Shine", "Eric Prydz Private",
 * "⁠ ⁠Matt Darey", "Paul Miller 2008". Returns the clean name, `null` when the credit is not a
 * name at all ("Be Right There (Original Mix)", "Unknown Artist"), or the same text when nothing
 * needs changing.
 */
const SHOW_LABELS =
  /^(?:guest mix|protocol spotlight|record of the week|wonder of the week|classic of the week|tune of the week|flashback|most voted track|hardwell exclusive|revealed radar\s*#?\d*|future favou?rite|service for dreamers|progressive pick|club killer|trending track|throwback|world premiere|premiere|exclusive)\b/i;

export function cleanCreditName(raw: string): string | null {
  const original = raw.normalize("NFC");
  let name = original;
  // Invisible marks, stray punctuation and timestamps at the start.
  name = name.replace(/[\u200b-\u200f\u2060\ufeff]/g, "");
  name = name.replace(/^\s*\[\s*\d{1,2}:\d{2}(?::\d{2})?\s*\]\s*/, "");
  name = name.replace(/^\s*\d{1,3}:\s+/, "");
  name = name.replace(/^[\s'‘’"“”\][?.,:;*-]+/, "").replace(/^&\s+/, "");
  // "GUEST MIX: SQU4RE: J Ribbon" → "J Ribbon"
  if (SHOW_LABELS.test(name) && name.includes(":")) name = name.slice(name.lastIndexOf(":") + 1);
  name = name.trim();

  if (!name || name.startsWith("(")) return null;
  // A track title, not an artist.
  if (
    /\((?:[^)]*\b(?:mix|remix|edit|rework|bootleg|version|vip|dub|flip)\b[^)]*)\)?$/i.test(name)
  ) {
    return null;
  }
  if (/\b(?:edit|remix|mix)\)$/i.test(name)) return null;
  if (/^(?:unknown(?: artist)?|id|id id|mix \d+|various artists?|tba|tbc|untitled)$/i.test(name)) {
    return null;
  }

  // Words that belong to the track, at the end of the name.
  // (Not after "&" or "and": "Luude & 1991" is two artists.)
  name = name.replace(
    /(?<!&|\band)\s+(?:extended|private|bootleg|intro|outro|vip|unreleased|edit|mashup)$/i,
    "",
  );
  name = name.replace(/(?<!&|\band)\s+(?:19|20)\d{2}$/i, "");
  name = name.replace(/\s{2,}/g, " ").trim();
  if (!name) return null;
  return name === original ? raw : name;
}
