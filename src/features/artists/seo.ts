import { cleanCreditName } from "@/features/tracks/credit-cleanup";
/**
 * Visibility, indexing and SEO text for artist and track pages. Pure functions.
 * Both page types exist only because of published sets: they are never public on their own.
 */

/* ---------- Artists ---------- */

export type ArtistStats = {
  isMerged: boolean;
  /** Published sets where the artist performed. */
  publishedSets: number;
  /** Of those, sets whose page is indexable. */
  indexableSets: number;
  /** Appearances of the artist's verified tracks in published sets. */
  trackAppearances: number;
  /** The artist's name (pages with a messy name are not indexed). */
  name?: string;
  /** Of those, appearances in sets whose page is indexed (defaults to all of them). */
  indexedTrackAppearances?: number;
};

/** An indexed set or 3 verified plays (unlimited indexing in Dec 2026 cut Google traffic). */
export const MIN_TRACK_APPEARANCES_FOR_ARTIST = 3;

export function evaluateArtistPage(stats: ArtistStats): {
  visibility: "published" | "draft";
  indexable: boolean;
  reasons: string[];
} {
  const visible = !stats.isMerged && (stats.publishedSets > 0 || stats.trackAppearances > 0);
  const reasons: string[] = [];
  if (stats.isMerged) reasons.push("Merged into another artist (duplicate).");
  if (!visible && !stats.isMerged) reasons.push("No published set or verified track yet.");
  if (
    visible &&
    stats.indexableSets === 0 &&
    (stats.indexedTrackAppearances ?? stats.trackAppearances) < MIN_TRACK_APPEARANCES_FOR_ARTIST
  ) {
    reasons.push(
      `Thin page: needs an indexed set or at least ${MIN_TRACK_APPEARANCES_FOR_ARTIST} verified track plays.`,
    );
  }
  // A name with extra text around it ("GUEST MIX: …", "… Extended") waits for the clean-up.
  if (visible && stats.name !== undefined && cleanCreditName(stats.name) !== stats.name) {
    reasons.push("The name needs cleaning up first.");
  }
  return {
    visibility: visible ? "published" : "draft",
    indexable: visible && reasons.length === 0,
    reasons,
  };
}

export function artistSeoTitle(name: string): string {
  return `${name} DJ Sets & Tracklists`;
}

export function artistDescription(input: { name: string; sets: number; tracks: number }): string {
  const parts = [
    input.sets > 0 ? `${input.sets} DJ ${input.sets === 1 ? "set" : "sets"} with tracklists` : null,
    input.tracks > 0 ? `${input.tracks} ${input.tracks === 1 ? "track" : "tracks"}` : null,
  ].filter(Boolean);
  const facts = parts.length > 0 ? `: ${parts.join(" and ")}` : "";
  return `${input.name}${facts}. See every set, track and the times they were played.`.slice(
    0,
    160,
  );
}

/* ---------- Tracks ---------- */

export type TrackStats = {
  isMerged: boolean;
  /** Distinct published sets in which the track is a verified entry. */
  publishedSets: number;
  /** Of those, sets whose page is indexed (defaults to all of them). */
  indexableSets?: number;
};

/** Two published sets (unlimited indexing in Dec 2026 cut Google traffic). */
export const MIN_SETS_FOR_TRACK = 2;

export function evaluateTrackPage(stats: TrackStats): {
  visibility: "published" | "draft";
  indexable: boolean;
  reasons: string[];
} {
  const visible = !stats.isMerged && stats.publishedSets > 0;
  const reasons: string[] = [];
  if (stats.isMerged) reasons.push("Merged into another track (duplicate).");
  if (!visible && !stats.isMerged) reasons.push("Not verified in any published set yet.");
  if (visible && stats.publishedSets < MIN_SETS_FOR_TRACK) {
    reasons.push(
      `Thin page: played in ${stats.publishedSets} of at least ${MIN_SETS_FOR_TRACK} published sets.`,
    );
  } else if (visible && (stats.indexableSets ?? stats.publishedSets) < MIN_SETS_FOR_TRACK) {
    reasons.push("Waiting: none of its sets is open to search engines yet.");
  }
  return {
    visibility: visible ? "published" : "draft",
    indexable: visible && reasons.length === 0,
    reasons,
  };
}

/** "Artist – Title (Version)" for headings. */
/**
 * A title typed in sentence case ("Born for the weekend") gets capitals on every word, the way
 * track titles are written ("Born For The Weekend"). Titles with their own capitals elsewhere,
 * or all lowercase / all capitals (an artist's style), stay as they are.
 */
export function tidyTrackTitle(title: string): string {
  const words = title.trim().split(/\s+/);
  if (words.length < 2) return title;
  const [first = "", ...rest] = words;
  const sentenceCase =
    /^\p{Lu}/u.test(first) &&
    rest.some((word) => /^\p{Ll}/u.test(word)) &&
    rest.every((word) => !/\p{Lu}/u.test(word));
  if (!sentenceCase) return title;
  return words
    .map((word) => word.replace(/^(\p{Ll})/u, (letter) => letter.toUpperCase()))
    .join(" ");
}

export function trackDisplayName(input: {
  artists: string[];
  title: string;
  version: string | null;
}): string {
  const who = input.artists.join(", ");
  const title = tidyTrackTitle(input.title);
  const what = input.version ? `${title} (${input.version})` : title;
  return who ? `${who} – ${what}` : what;
}

/** SEO title without brand: "Artist - Title (Version)" (a plain hyphen, as search results show). */
export function trackSeoTitle(input: {
  artists: string[];
  title: string;
  version: string | null;
}): string {
  return trackDisplayName(input).replace(/\s+[–—]\s+/g, " - ");
}

export function trackDescription(input: { displayName: string; sets: number }): string {
  const played =
    input.sets > 0 ? ` Played in ${input.sets} DJ ${input.sets === 1 ? "set" : "sets"}.` : "";
  return `${input.displayName}.${played} See which DJs played it, when, and other versions.`.slice(
    0,
    160,
  );
}
