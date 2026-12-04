import { normalizeName } from "../../lib/text/normalize";
import { KNOWN_ARTISTS } from "./known-artists";
import { RADIO_SHOWS } from "./radio-shows";
import { cleanPerformer } from "./schema";

/**
 * Who played, read from the performer part of a set title, without the show, the event or the
 * extras that titles glue to artist names. Built from what the catalogue got wrong:
 * - a show or event in place of a performer: "A State of Trance", "Global DJ", "I AM HARDSTYLE
 *   Radio", "The Long Weekend", "KNOCKOUT OUTDOOR 2026 END SHOW" → dropped (the title then names
 *   the DJ after "by", or the show's host plays);
 * - "538 Dance Department by Armin van Buuren" → "Armin van Buuren";
 * - extras after a known name: "Aly & Fila Year In Review Part 1" → "Aly & Fila",
 *   "Joris Voorn ADE House Party" → "Joris Voorn", "Armin van Buuren celebrating 25 years…";
 * - a guest after a known name: "Aly & Fila Dan Stone" → "Aly & Fila", "Dan Stone";
 * - "Armin van Buuren F2F Giuseppe Ottaviani", "A vs B", "A x B" → two performers;
 * - two known artists joined by "&": "Frontliner & Phuture Noize" → two performers
 *   (a duo with its own name, like "Aly & Fila", stays one);
 * - file names: "Chris Metcalfe.mp4" → "Chris Metcalfe";
 * - "Dombresky Presents" → "Dombresky".
 */

const KNOWN = new Map(KNOWN_ARTISTS.map((name) => [normalizeName(name), name]));
/** Longest names first, so "Armin van Buuren" wins over "Armin". */
const KNOWN_BY_LENGTH = [...KNOWN.entries()].sort((a, b) => b[0].length - a[0].length);

const SHOWS = RADIO_SHOWS.flatMap((show) => [
  { key: normalizeName(show.name), host: show.host },
  ...(show.short ? [{ key: normalizeName(show.short), host: show.host }] : []),
]).filter((show) => show.key.length >= 3);

/** Words that name a show, an event or an episode, never a person. */
const EVENT_WORDS =
  /\b(?:radio|podcast|show|party|festival|weekend|top\s+\d+|review|celebrating|anniversary|takeover|episode|edition|outdoor|sessions?|tour|broadcast|special|part\s+\d+|department|world\s+tour|hotmix|end\s+show|day|movie|aftermovie)\b/i;

/** Words about the set, not a person: "Craig Connelly, vinyl", "… (extended set)". */
const SET_WORDS =
  /^(?:vinyl(?:\s+(?:set|only))?|all\s+night\s+long|extended\s+set|closing\s+set|opening\s+set|warm[\s-]?up(?:\s+set)?|full\s+set|dj\s+set|live\s+set|hybrid\s+set|b2b)$/i;

/** "BrennanHeart" (a channel handle) is "Brennan Heart". */
const KNOWN_COMPACT = new Map(
  KNOWN_ARTISTS.map((name) => [normalizeName(name).replace(/\s+/g, ""), name]),
);

function known(name: string): string | undefined {
  const key = normalizeName(name);
  return KNOWN.get(key) ?? KNOWN_COMPACT.get(key.replace(/\s+/g, ""));
}

function showNamed(name: string): { host: string } | undefined {
  const key = normalizeName(name);
  return SHOWS.find(
    (show) =>
      key === show.key ||
      key.startsWith(`${show.key} `) ||
      // "Global DJ" for "Global DJ Broadcast"
      (key.includes(" ") && show.key.startsWith(`${key} `)),
  );
}

/** A known artist at the start of a longer name: the artist and what follows. */
function knownPrefix(name: string): { artist: string; rest: string } | null {
  const key = normalizeName(name);
  for (const [knownKey, spelling] of KNOWN_BY_LENGTH) {
    if (key.startsWith(`${knownKey} `)) {
      const words = knownKey.split(" ").length;
      // Same number of words in the original (normalising only changes letters and "&").
      const parts = name.trim().split(/\s+/);
      let taken = 0;
      let index = 0;
      while (index < parts.length && taken < words) {
        taken += normalizeName(parts[index]!).split(" ").filter(Boolean).length;
        index += 1;
      }
      return { artist: spelling, rest: parts.slice(index).join(" ") };
    }
  }
  return null;
}

function onePerformer(raw: string): string[] {
  let name = raw
    .trim()
    .replace(/\.(?:mp4|mp3|wav|m4a|flac)$/i, "")
    .replace(/\s+(?:presents|pres\.?)$/i, "")
    .trim();
  if (!name) return [];
  // "538 Dance Department by Armin van Buuren": the show before "by", the DJ after.
  const by = /^(.+?)\s+by\s+(.+)$/i.exec(name);
  if (by && !known(by[1]!)) name = by[2]!;
  const cleaned = cleanPerformer(name);
  if (!cleaned || SET_WORDS.test(cleaned)) return [];
  name = cleaned;
  const spelled = known(name);
  if (spelled) return [spelled];
  if (showNamed(name)) return [];
  // "Frontliner & Phuture Noize": two known artists.
  const pair = /^(.+?)\s+(?:&|and)\s+(.+)$/i.exec(name);
  if (pair && known(pair[1]!) && known(pair[2]!)) return [known(pair[1]!)!, known(pair[2]!)!];
  const prefix = knownPrefix(name);
  if (prefix) {
    const rest = cleanPerformer(prefix.rest.replace(/^(?:with|feat\.?|ft\.?)\s+/i, ""));
    if (!rest || EVENT_WORDS.test(rest) || /\d/.test(rest) || rest.split(" ").length > 3) {
      return [prefix.artist];
    }
    return [prefix.artist, known(rest) ?? rest];
  }
  if (EVENT_WORDS.test(name)) return [];
  return [name];
}

/**
 * Cleans a performer list ("A b2b B", "A, B & C") into names. `title` is the whole set title:
 * when every name drops out (only a show was named), the DJ named after "by" in the title, or
 * the show's host, plays. Returns the names in order, without repeats.
 */
export function refinePerformers(performers: string, title = ""): string[] {
  const names: string[] = [];
  let show: { host: string } | undefined;
  for (const part of performers.split(/\s+(?:b2b|f2f|vs\.?|x)\s+|,\s*/i)) {
    if (!part.trim()) continue;
    show ??= showNamed(part.trim());
    for (const name of onePerformer(part)) {
      const compact = (value: string) => normalizeName(value).replace(/\s+/g, "");
      if (!names.some((n) => compact(n) === compact(name))) names.push(name);
    }
  }
  if (names.length > 0) return names;
  const byInTitle = /\bby\s+([\p{L}\p{N}&.' -]{2,40}?)(?:\s+(?:19|20)\d{2}\b|\s*[|(\-–—]|$)/iu.exec(
    title,
  );
  if (byInTitle) {
    const found = onePerformer(byInTitle[1]!);
    if (found.length > 0) return found;
  }
  // "Circo Loco Radio 159 - Michael Bibi 2020", "The Last Ever Noisia Show": a known artist
  // elsewhere in the title.
  const key = ` ${normalizeName(title)} `;
  const inTitle = KNOWN_BY_LENGTH.find(([knownKey]) => key.includes(` ${knownKey} `));
  if (inTitle) return [inTitle[1]];
  // "Liquicity Festival 2026 | Aktive": the other part of the title is a plain name.
  const other = title
    .split(/\s+[|–—-]\s+|\s*\|\s*/)
    .map((part) => part.trim())
    .find(
      (part) =>
        part &&
        normalizeName(part) !== normalizeName(performers) &&
        !EVENT_WORDS.test(part) &&
        !/\d/.test(part) &&
        !showNamed(part) &&
        part.split(/\s+/).length <= 4,
    );
  if (other) {
    const found = onePerformer(other);
    if (found.length > 0) return found;
  }
  return show ? [show.host] : [];
}

/** The names as one performer field: "A b2b B" when they played together, else "A, B". */
export function joinPerformers(names: string[], together: boolean): string {
  return names.join(together ? " b2b " : ", ");
}
