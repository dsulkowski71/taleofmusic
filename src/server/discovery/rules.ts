/** What counts as a set, and as a set with a tracklist, when finding sets automatically. */

/** "With tracklist": at least 8 tracks, 5 of them named (the indexing minimum for a set page). */
export const MIN_TRACKLIST = 8;
export const MIN_NAMED = 5;
/** Shorter uploads are clips, not sets. */
export const MIN_SET_SECONDS = 30 * 60;
/** Owner's rhythm (Dec 2026): channels every 12 hours, a new upload read 12 hours after it was
 * found, and one without a tracklist checked again once a day, for two weeks. */
export const CHANNEL_CHECK_HOURS = 12;
export const RECHECK_DAYS = 1;
export const MAX_CHECKS = 14;
/** First read 12 hours after the upload was found: time for the tracklist in the comments. */
export const FIRST_READ_AFTER_MS = 12 * 60 * 60 * 1000;

export function firstReadAt(_publishedAt: Date | null, now = new Date()): Date {
  return new Date(now.getTime() + FIRST_READ_AFTER_MS);
}

const NOT_A_SET =
  /\b(trailer|teaser|aftermovie|after movie|recap|highlights?|interview|announcement|line-?up|tickets?|behind the scenes|vlog|#shorts?|shorts)\b/i;

/** Upload title and length → why it is not a set, or null. */
export function notASetReason(upload: { title: string; durationSeconds: number | null }) {
  if (NOT_A_SET.test(upload.title)) return "Not a set (trailer, aftermovie, interview…)";
  if (upload.durationSeconds !== null && upload.durationSeconds < MIN_SET_SECONDS) {
    return "Shorter than 30 minutes";
  }
  return null;
}

/** What a watched channel is: decides how its titles are read. */
export const SOURCE_KINDS = [
  { value: "dj", label: "DJ's own channel (the DJ plays every set)" },
  { value: "festival", label: "Festival" },
  { value: "series", label: "Event series or club night (Boiler Room, Cercle…)" },
  { value: "club", label: "Club" },
  { value: "radio_show", label: "Radio show or podcast" },
  { value: "radio_station", label: "Radio station (SLAM!, BBC Radio 1…)" },
  { value: "label", label: "Record label" },
  { value: "other", label: "Other" },
] as const;
