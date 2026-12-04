import { detectGenres, genreName, type GenreSlug } from "@/features/genres/genres";
import { normalizeName } from "../../lib/text/normalize";
import { KNOWN_ARTISTS } from "./known-artists";
import { joinPerformers, refinePerformers } from "./performers";
import { RADIO_SHOWS } from "./radio-shows";

/**
 * Reads set details from what the source says about itself — the upload title, the description
 * and any pasted text. Everything found is a suggestion that pre-fills the editor; the editor
 * confirms it by saving. Nothing is guessed beyond what the text states: a year in the title is
 * a year, a full date is a date, and the upload date is never used as the performance date.
 */

export type DetectedDetails = {
  performers: string;
  displayTitle: string;
  performedOn: string;
  occasion: {
    kind: "none" | "festival" | "event";
    festival: string;
    editionYear: string;
    editionLabel: string;
    event: string;
    stage: string;
    venue: string;
    city: string;
    country: string;
  };
  /** Genres named in the title or the opening lines of the description. */
  genres: GenreSlug[];
  /** Human-readable list of what was filled in, e.g. "festival “Tomorrowland 2025” (title)". */
  found: string[];
};

/**
 * Well-known festival brands. A title naming one of these is about that festival; other names
 * become a festival only with the word "festival"/"fest" or when already in the catalogue.
 */
export const KNOWN_FESTIVALS = [
  "Tomorrowland",
  "Defqon.1",
  "Qlimax",
  "Awakenings",
  "Ultra Music Festival",
  "Ultra Europe",
  "EDC Las Vegas",
  "EDC Orlando",
  "EDC Mexico",
  "Electric Daisy Carnival",
  "Mysteryland",
  "Creamfields",
  "Parookaville",
  "Untold",
  "Dreambeach",
  "Medusa Festival",
  "Electric Love",
  "Airbeat One",
  "Nature One",
  "Mayday",
  "Time Warp",
  "Sonar",
  "Dekmantel",
  "DGTL",
  "Loveland",
  "Hard Summer",
  "Lollapalooza",
  "Coachella",
  "Electric Zoo",
  "Decibel Outdoor",
  "Intents Festival",
  "Reverze",
  "Supremacy",
  "Rebirth Festival",
  "Hard Bass",
  "Q-Base",
  "Thunderdome",
  "Masters of Hardcore",
  "Dominator",
  "Kappa FuturFestival",
  "Movement",
  "Balaton Sound",
  "Sziget",
  "EXIT Festival",
  "Sunburn",
  "Beyond Wonderland",
  "Lost Lands",
  "World Club Dome",
  "Fusion Festival",
  "Amsterdam Dance Event",
  "Sensation",
  "Transmission",
  "A State of Trance",
  "Escape Psycho Circus",
  "Holy Ship",
  "Ozora",
  "Boom Festival",
  "Wonderland",
  "Unity Festival",
  "Pol'and'Rock",
  "Audioriver",
  "Tauron Nowa Muzyka",
  "Open'er",
  "Sunrise Festival",
  "Mystic Festival",
  "Tomorrowland Winter",
  "Luminosity Beach Festival",
  "Dreamstate",
  "Rampage",
  "Let It Roll",
  "Sun and Bass",
  "Outlook Festival",
  "Sonus Festival",
  "Monegros Desert Festival",
  "Defected Croatia",
  "Cercle Festival",
  "Amsterdam Music Festival",
  "Creamfields South",
  "Ultra Europe",
  "Untold Dubai",
];

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

const SET_WORDS =
  /\b(full|live|dj\s?set|hd|hq|4k|official|video|audio|recording|set|mix|liveset|aftermovie|stream|livestream|broadcast)\b/gi;
const STAGE_WORDS =
  /\b(main\s?stage|stage|area|tent|arena|room|hall|floor|garden|dome|cave|hangar|terrace|cathedral|freedom|core)\b/i;
const WEEKEND = /\b(?:weekend|wknd|w)\s?([1-4])\b/i;
const YEAR = /\b(19[5-9]\d|20[0-9]\d)\b/;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function validDate(y: number, m: number, d: number): string | null {
  if (y < 1950 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/** Full dates only: 2025-07-20, 20.07.2025, 20/07/2025, 20 July 2025, July 20, 2025. */
export function findDate(text: string): string | null {
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const dmy = text.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/);
  if (dmy) return validDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
  const monthNames = MONTHS.join("|");
  const dayMonth = text.match(
    new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthNames})\\s+(\\d{4})\\b`, "i"),
  );
  if (dayMonth) {
    return validDate(
      Number(dayMonth[3]),
      MONTHS.indexOf((dayMonth[2] ?? "").toLowerCase()) + 1,
      Number(dayMonth[1]),
    );
  }
  const monthDay = text.match(
    new RegExp(`\\b(${monthNames})\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "i"),
  );
  if (monthDay) {
    return validDate(
      Number(monthDay[3]),
      MONTHS.indexOf((monthDay[1] ?? "").toLowerCase()) + 1,
      Number(monthDay[2]),
    );
  }
  return null;
}

/** Removes full dates (any supported format) so they don't end up in names. */
function stripDates(value: string): string {
  const monthNames = MONTHS.join("|");
  return value
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
    .replace(/\b\d{1,2}[./]\d{1,2}[./]\d{4}\b/g, " ")
    .replace(new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:${monthNames})\\s+\\d{4}\\b`, "gi"), " ")
    .replace(
      new RegExp(`\\b(?:${monthNames})\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b`, "gi"),
      " ",
    );
}

function tidy(value: string): string {
  return value
    .replace(/[[\](){}]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s\-–—|:@,.]+|[\s\-–—|:@,.]+$/g, "")
    .trim();
}

/** Strips "Live", "Full Set", "DJ Set", "(Official Video)" and the like. */
function stripSetWords(value: string): string {
  return tidy(value.replace(SET_WORDS, " ").replace(/\s+@\s*$/, ""));
}

function findKnown(text: string, names: readonly string[]): string | null {
  const haystack = ` ${normalizeName(text)} `;
  let best: string | null = null;
  for (const name of names) {
    const needle = normalizeName(name);
    if (!needle) continue;
    if (haystack.includes(` ${needle} `) && (!best || needle.length > normalizeName(best).length)) {
      best = name;
    }
  }
  return best;
}

/**
 * Splits "Performer @ Occasion", "Performer - Live at Occasion", "Performer | Occasion | Stage".
 * Returns the performer part and the remaining parts.
 */
function splitTitle(title: string): { performer: string; rest: string[] } {
  const atMatch = title.match(/^(.*?)\s+(?:@|(?:live\s+)?at|(?:live\s+)?from)\s+(.+)$/i);
  if (atMatch?.[1] && atMatch[2] && !/[|–—]| - /.test(atMatch[1])) {
    return { performer: atMatch[1], rest: atMatch[2].split(/\s*[|–—]\s*|\s+-\s+/) };
  }
  const parts = title.split(/\s*[|–—]\s*|\s+-\s+/).filter((part) => tidy(part));
  const [first = "", ...rest] = parts;
  // "Live @ Tomorrowland" as the second part.
  return {
    performer: first,
    rest: rest.map((part) => part.replace(/^(?:live\s+)?(?:@|at|from)\s+/i, "")),
  };
}

const ARTIST_SPELLING = new Map(KNOWN_ARTISTS.map((name) => [normalizeName(name), name]));

/** "DJ ISAAC b2b tiesto" → "DJ Isaac b2b Tiësto": known names take their own spelling. */
export function spellArtists(performers: string): string {
  const whole = ARTIST_SPELLING.get(normalizeName(performers));
  if (whole) return whole;
  return performers
    .split(/(\s+(?:b2b|&|x|vs\.?|and|f2f)\s+|,\s*)/i)
    .map((part) => ARTIST_SPELLING.get(normalizeName(part)) ?? part)
    .join("");
}

const GUEST_WORDS =
  /\b(?:guest\s*mix(?:\s+by)?|guest\s+by|guest|residency\s+mix|podcast|presents|with|by)\b/i;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * "A State of Trance Episode 1303 - Guest by Portex", "Portrex - ASOT 1303 Guest Mix",
 * "PRISMATIC by Tiësto 044": an episode of a radio show. Returns the show, the episode and who
 * plays (the guest named in the title, else the host). A show name without an episode number
 * (e.g. the A State of Trance festival) is not an episode.
 */
/**
 * An event name written in capitals, in normal case: "VERKNIPT X FACE 2 FACE" → "Verknipt x
 * Face 2 Face". Short words (NL, ADE, UK) and names with lower-case letters stay as written.
 */
/** Shows and festivals keep their own spelling ("I AM HARDSTYLE", "Defqon.1"). */
const KNOWN_SPELLINGS = [...RADIO_SHOWS.map((show) => show.name), ...KNOWN_FESTIVALS].sort(
  (a, b) => b.length - a.length,
);
function keepKnownSpelling(text: string): string {
  let out = text;
  for (const name of KNOWN_SPELLINGS) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(name)}(?![\\p{L}\\p{N}])`, "giu");
    out = out.replace(pattern, name);
  }
  return out;
}

export function calmCaps(text: string): string {
  const allCaps = !/\p{Ll}/u.test(text);
  return text.replace(/\p{L}[\p{L}'.]*/gu, (word) => {
    if (/\p{Ll}/u.test(word)) return word;
    if (allCaps && word === "X") return "x";
    // Words in capitals: four letters or more ("SANTIAGO", "VERKNIPT"); short ones (NL, ADE,
    // RED, UK) may be names written that way.
    if (word.length <= 3) return word;
    return word[0] + word.slice(1).toLowerCase();
  });
}

/**
 * The part after the performers without what repeats them: "Episode 156 by Brennan Heart by
 * BrennanHeart" → "Episode 156", "Planet Perfecto 839 ft. Paul Oakenfold" → "Planet Perfecto 839",
 * "@astateoftrance" handles, "Live from FROM Santiago" → "Live from Santiago".
 */
export function tidyDisplayTitle(title: string): string {
  const split = /^(.+?) - (.+)$/.exec(title);
  if (!split) return title;
  const performers = split[1]!;
  let rest = split[2]!;
  const names = performers.split(/\s+b2b\s+|,\s*/i).filter(Boolean);
  for (const name of names) {
    const loose = escapeRegExp(name).replace(/\\?\s+/g, "\\s*");
    rest = rest.replace(
      new RegExp(
        String.raw`\s*\b(?:guest\s*mix\s+by|guest\s+by|guestmix\s+by|by|ft\.?|feat\.?|with)\s+${loose}\b`,
        "gi",
      ),
      " ",
    );
  }
  rest = rest
    .replace(/@\S+/g, " ")
    .replace(/\b(\p{L}+)\s+\1\b/giu, "$1")
    .replace(/\s+/g, " ")
    .replace(/[\s,;:|–—-]+$/, "")
    .trim();
  rest = keepKnownSpelling(calmCaps(rest));
  return rest ? `${performers} - ${rest}` : performers;
}

export function detectRadioEpisode(
  title: string,
): { show: string; episode: string; performers: string; host: string } | null {
  for (const show of RADIO_SHOWS) {
    const names = [show.name, show.short].filter((n) => n.length >= 3).map(escapeRegExp);
    const pattern = new RegExp(
      String.raw`(?:^|[\s|–—\-:(])(?:${names.join("|")})(?:\s+(?:radio|podcast|show))?(?:\s+by\s+${escapeRegExp(show.host)})?\s*(?:[-–—|:]\s*)?(?:episode|ep\.?|#|no\.?|vol\.?)?\s*(\d{1,4})\b`,
      "i",
    );
    const match = pattern.exec(title);
    if (!match?.[1]) continue;
    const episode = match[1];
    if (/^(19|20)\d\d$/.test(episode)) continue; // a year, not an episode
    // Everything except the show part: who plays.
    const others = title
      .replace(match[0], " | ")
      .replace(/@\S+/g, " ")
      .split(/\s*[|–—]\s*|\s+-\s+/)
      .map((part) =>
        tidy(
          stripSetWords(part)
            .replace(GUEST_WORDS, " ")
            .replace(YEAR, " ")
            .replace(/\bf2f\b/gi, " b2b "),
        ),
      )
      .filter((part) => part && !/^(?:live|mix|set|episode|ep)$/i.test(part));
    const guest = (others[0] ?? "")
      .replace(/\s+(?:london|amsterdam|utrecht|rotterdam|miami|ibiza|new york|los angeles)$/i, "")
      .replace(/\s+b2b\s+/gi, " b2b ")
      .trim();
    return {
      show: show.name,
      episode,
      performers: spellArtists(guest || show.host),
      host: show.host,
    };
  }
  return null;
}

export type DetectInput = {
  /** Upload title or the first line of pasted text. */
  title: string | null;
  description?: string | null;
  /** Festival names already in the catalogue (preferred over the built-in list). */
  knownFestivals?: readonly string[];
  /** Day the platform says it was played (e.g. a livestream's start), "YYYY-MM-DD". */
  recordedOn?: string | null;
  /** The DJ whose own channel this comes from: the performer when the title names none. */
  channelArtist?: string | null;
};

export function detectSetDetails(input: DetectInput): DetectedDetails {
  const empty: DetectedDetails = {
    performers: "",
    displayTitle: "",
    performedOn: "",
    occasion: {
      kind: "none",
      festival: "",
      editionYear: "",
      editionLabel: "",
      event: "",
      stage: "",
      venue: "",
      city: "",
      country: "",
    },
    genres: [],
    found: [],
  };
  // Hashtags go, "#207" (an episode number) stays.
  const title = (input.title ?? "")
    .replace(/#(?!\d)\S+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) return empty;
  const result = structuredClone(empty);
  const description = input.description ?? "";

  // A radio show or podcast episode: the show is the event, the guest (or host) plays.
  const episode = detectRadioEpisode(title);
  if (episode) {
    episode.performers =
      joinPerformers(refinePerformers(episode.performers, title), true) || episode.host;
    result.performers = episode.performers;
    result.occasion.kind = "event";
    result.occasion.event = `${episode.show} ${episode.episode}`;
    result.displayTitle = `${episode.performers} - ${episode.show} ${episode.episode}`;
    const textDate = findDate(title) ?? findDate(description);
    const recorded = /^\d{4}-\d{2}-\d{2}$/.test(input.recordedOn ?? "") ? input.recordedOn! : null;
    if (textDate ?? recorded) result.performedOn = (textDate ?? recorded)!;
    result.found.push(
      `radio show “${episode.show}”, episode ${episode.episode}`,
      `performers “${episode.performers}” (${episode.performers === episode.host ? "host" : "title"})`,
      `public name “${result.displayTitle}”`,
    );
    result.genres = detectGenres(`${title} ${description.split("\n").slice(0, 3).join(" ")}`);
    return result;
  }

  const { performer, rest } = splitTitle(title);
  // "Live from Medellín" / "Live at Awakenings" stays in the public name.
  const connectorMatch = title.match(/\blive\s+(from|at)\b/i)?.[1]?.toLowerCase();
  const connector = connectorMatch ? `Live ${connectorMatch}` : "";
  const performers = stripSetWords(performer)
    .replace(/\s+(?:b2b|vs\.?|x)\s+/gi, " b2b ")
    .replace(/\s+b2b\s+/gi, " b2b ");
  if (performers && rest.length > 0) {
    result.performers = performers;
    result.found.push(`performers “${performers}” (title)`);
  }

  // On a DJ's own channel, a title like "Live @ City Market, Los Angeles" names no performer.
  const channelArtist = input.channelArtist?.trim();
  if (channelArtist && (!result.performers || /^live\b/i.test(performer.trim()))) {
    result.performers = channelArtist;
    if (!rest.length || /^live\b/i.test(performer.trim())) {
      rest.unshift(performer.replace(/^live\s*(?:@|at|from)?\s*/i, ""));
    }
    result.found.push(`performers “${channelArtist}” (channel)`);
  }

  if (result.performers) {
    // "Team Green: Atmozfears", "Nicky Romero PRR715", "Loudness 2026" (an event): names only.
    const names = refinePerformers(result.performers, title);
    // "Liquicity Festival 2026 | Aktive": the performer stood in the second part, so the first
    // part is the occasion.
    const swapped = rest.findIndex(
      (part) => names.length === 1 && normalizeName(tidy(part)) === normalizeName(names[0]!),
    );
    if (swapped >= 0 && normalizeName(performer) !== normalizeName(names[0]!)) {
      rest[swapped] = performer;
    }
    result.performers = joinPerformers(names, /\s(?:b2b|f2f|vs\.?|x)\s/i.test(result.performers));
    if (result.performers) result.performers = spellArtists(result.performers);
  }

  const restText = rest.join(" | ");
  const textDate = findDate(title) ?? findDate(description);
  const recorded = /^\d{4}-\d{2}-\d{2}$/.test(input.recordedOn ?? "") ? input.recordedOn! : null;
  const date = textDate ?? recorded;
  if (date) {
    result.performedOn = date;
    result.found.push(
      `date ${date} (${textDate ? (findDate(title) ? "title" : "description") : "livestream"})`,
    );
  }
  const year = restText.match(YEAR)?.[1] ?? (date ? date.slice(0, 4) : "");

  // Stage: a part that names one ("Mainstage", "Area V", "Freedom Stage").
  let stage = "";
  const occasionParts: string[] = [];
  for (const part of rest) {
    const clean = stripSetWords(stripDates(part).replace(YEAR, " ").replace(WEEKEND, " "));
    if (!clean) continue;
    if (!stage && STAGE_WORDS.test(clean) && occasionParts.length > 0) stage = clean;
    else occasionParts.push(clean);
  }
  // "(Mainstage)" inside the occasion part.
  const bracketStage = restText.match(/\(([^)]*?(?:stage|area|tent|arena|room)[^)]*)\)/i)?.[1];
  if (!stage && bracketStage) stage = tidy(bracketStage);

  let occasionText = occasionParts[0] ? tidy(occasionParts[0].replace(stage, " ")) : "";
  const knownList = [...(input.knownFestivals ?? []), ...KNOWN_FESTIVALS];
  // "VERKNIPT X FACE 2 FACE @ ZIGGO DOME AMSTERDAM NL": the event, then the place.
  // "FANTASM GROOVE @ VERKNIPT CROATIA": a set name, then the festival.
  let placeAfterAt = "";
  const at = /^(.+?)\s+@\s+(.+)$/.exec(occasionText);
  if (at) {
    const [, before = "", after = ""] = at;
    if (findKnown(after, knownList) && !findKnown(before, knownList)) {
      occasionText = tidy(after);
    } else {
      occasionText = tidy(before);
      placeAfterAt = tidy(after);
    }
  }
  // "Drumcode Night, Tobacco Dock London": the part after the comma names the place.
  let placeFromTitle = "";
  if (occasionText.includes(",")) {
    const [name = "", ...place] = occasionText.split(",");
    occasionText = tidy(name);
    placeFromTitle = tidy(place.join(","));
  }
  const known = knownList;
  // "VERKNIPT X FACE 2 FACE @ …": a festival's own event with a name of its own stays whole.
  const ownEvent =
    at && findKnown(occasionText, known)?.toLowerCase() !== occasionText.toLowerCase();
  const festival = ownEvent
    ? null
    : (findKnown(occasionText, known) ??
      (/\b(festival|fest)\b/i.test(occasionText) ? occasionText : null));
  const weekend = restText.match(WEEKEND)?.[1];

  if (festival) {
    result.occasion.kind = "festival";
    result.occasion.festival = festival;
    result.occasion.editionYear = year;
    if (weekend) result.occasion.editionLabel = `Weekend ${weekend}`;
    result.found.push(
      `festival “${[festival, year, result.occasion.editionLabel].filter(Boolean).join(" ")}” (title)`,
    );
  } else if (occasionText && !/^(?:part\s*\d+|episode|ep\.?\s*\d+)/i.test(occasionText)) {
    result.occasion.kind = "event";
    result.occasion.event = occasionText;
    result.found.push(`event “${occasionText}” (title)`);
  }
  if (stage && result.occasion.kind !== "none") {
    result.occasion.stage = stage;
    result.found.push(`stage “${stage}” (title)`);
  }

  // "Venue: Ziggo Dome, Amsterdam" / "Location: …" lines in the description, else the title.
  const venueLine = description.match(/^\s*(?:venue|location|place|club)\s*:\s*(.+)$/im)?.[1];
  if (connector === "Live from" && placeFromTitle && result.occasion.kind === "event") {
    // "Live from Medellín, Colombia": a city and its country, not a venue.
    result.occasion.city = occasionText.slice(0, 120);
    result.occasion.country = placeFromTitle.slice(0, 120);
    result.found.push(`place “${occasionText}, ${placeFromTitle}” (title)`);
  } else if (!venueLine && (placeFromTitle || placeAfterAt)) {
    const place = placeFromTitle || placeAfterAt;
    result.occasion.venue = place.slice(0, 200);
    result.found.push(`venue “${placeFromTitle}” (title)`);
  }
  if (venueLine) {
    const [venue = "", city = ""] = venueLine.split(",").map((part) => tidy(part));
    if (venue) {
      result.occasion.venue = venue.slice(0, 200);
      result.occasion.city = city.slice(0, 120);
      result.found.push(`venue “${[venue, city].filter(Boolean).join(", ")}” (description)`);
    }
  }

  // Public name, owner's rule: "Massano - Live from Medellín 2026" — performers, a plain
  // hyphen, "Live from/at" when the title says so, the occasion without the country, the year.
  if (result.performers && result.occasion.kind !== "none") {
    const occasionName =
      result.occasion.kind === "festival"
        ? [result.occasion.festival, result.occasion.editionYear, result.occasion.editionLabel]
            .filter(Boolean)
            .join(" ")
        : [result.occasion.event, year].filter(Boolean).join(" ");
    result.displayTitle = tidyDisplayTitle(
      `${result.performers} - ${[connector, calmCaps(occasionName)].filter(Boolean).join(" ")}`,
    );
  } else {
    result.displayTitle = stripSetWords(title);
  }
  if (result.displayTitle) result.found.push(`public name “${result.displayTitle}”`);
  // Genres: the title, and the description's first lines that aren't part of a tracklist.
  const intro = description
    .split("\n")
    .filter((line) => line.trim() && !/\d{1,2}:\d{2}/.test(line))
    .slice(0, 3)
    .join(" ");
  result.genres = detectGenres(`${title} ${intro}`);
  if (result.genres.length > 0) {
    result.found.push(`genres ${result.genres.map((g) => `“${genreName(g)}”`).join(", ")}`);
  }
  return result;
}
