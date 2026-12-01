import { setPlatforms, type SetPlatformId } from "@/features/dj-sets/platforms";
import type { PlayableSet, PlayableSource } from "@/features/player/types";

/**
 * SEO rules for DJ set pages. Pure functions — unit tested.
 *
 * Example (owner's rule, November 2026):
 *   upload title   "Massano - Live from Medellín, Colombia (Full DJ Set 2026)"
 *   display title  "Massano - Live from Medellín 2026"            (the H1 on the page)
 *   SEO title      "Massano - Live from Medellín 2026 TRACKLIST"   (no brand)
 */

const TRACKLIST_SUFFIX = /\s+tracklist$/i;

/** Display title with a trailing "Tracklist" removed (so it is never doubled). */
function baseTitle(displayTitle: string): string {
  return displayTitle.trim().replace(TRACKLIST_SUFFIX, "");
}

/** The H1: the public name as it is. */
export function setPageHeading(displayTitle: string): string {
  return baseTitle(displayTitle);
}

const SEO_TITLE_SUFFIX = " TRACKLIST";
/** Search results show about 60 characters of a title. */
export const MAX_SEO_TITLE = 60;

/**
 * The <title> for search results: the public name followed by "TRACKLIST", shortened to fit
 * the search result (see shortenSetName). The page itself keeps the full name.
 */
export function setSeoTitle(displayTitle: string): string {
  const name = baseTitle(displayTitle).replace(/\s+/g, " ");
  return `${shortenSetName(name, MAX_SEO_TITLE - SEO_TITLE_SUFFIX.length)}${SEO_TITLE_SUFFIX}`;
}

const YEAR = /\b(?:19|20)\d{2}\b/g;

function cutWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > max / 2 ? cut.slice(0, space) : text.slice(0, max)).replace(/[\s,:;–—-]+$/, "");
}

/**
 * "Performer - Occasion Year" shortened to `max` characters, keeping the performer and the
 * year: first the part after "for" ("Historic Virginia Key Beach Park for We Belong Here:
 * Miami 2026" → "We Belong Here: Miami 2026"), then brackets, then words from the end of the
 * occasion.
 */
export function shortenSetName(name: string, max: number): string {
  if (name.length <= max) return name;
  const match = /^(.*?)\s+([-–—])\s+(.*)$/.exec(name);
  if (!match) return cutWords(name, max);
  const [, who = "", dash = "-", whatFull = ""] = match;
  const year = whatFull.match(YEAR)?.at(-1) ?? null;
  const withYear = (what: string) =>
    year && !what.includes(year) ? `${what.trim()} ${year}` : what.trim();
  const join = (what: string) => `${who} ${dash} ${what}`;

  let what = whatFull;
  if (/ for /i.test(what)) what = withYear(what.split(/ for /i).at(-1) ?? what);
  if (join(what).length <= max) return join(what);
  what = withYear(what.replace(/\s*\([^)]*\)/g, ""));
  if (join(what).length <= max) return join(what);
  // Words off the end of the occasion, the year kept.
  const room = max - who.length - dash.length - 2 - (year ? year.length + 1 : 0);
  if (room >= 8) {
    const words = what.replace(YEAR, "").replace(/\s+/g, " ").trim();
    return join(withYear(cutWords(words, room)));
  }
  return cutWords(name, max);
}

const listFormatter = new Intl.ListFormat("en-GB", { type: "conjunction" });

const MAX_DESCRIPTION = 160;

const dayFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const fold = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

/** "Played at Tomorrowland 2025, Boom on 21 July 2025." — facts the title doesn't already say. */
export function setOccasionSentence(input: {
  displayTitle: string;
  occasion?: string | null;
  place?: string | null;
  performedOn?: string | null;
}): string | null {
  const title = fold(input.displayTitle);
  const where = [input.occasion, input.place]
    .filter((v): v is string => Boolean(v && v.trim()))
    .filter((v) => !title.includes(fold(v)));
  const date =
    input.performedOn && /^\d{4}-\d{2}-\d{2}$/.test(input.performedOn)
      ? dayFormatter.format(new Date(`${input.performedOn}T00:00:00Z`))
      : null;
  if (where.length === 0 && !date) return null;
  return `Played${where.length > 0 ? ` at ${where.join(", ")}` : ""}${date ? ` on ${date}` : ""}.`;
}

/** Meta description built only from confirmed facts (the set record, not guesses). */
export function setDescription(input: {
  displayTitle: string;
  trackCount: number;
  unidentifiedCount: number;
  platforms: readonly SetPlatformId[];
  occasion?: string | null;
  place?: string | null;
  performedOn?: string | null;
  /** A few named tracks ("Artist – Title"): what people search for together with the set. */
  topTracks?: readonly string[];
  /** Genre names. */
  genres?: readonly string[];
}): string {
  const parts: string[] = [];
  const name = baseTitle(input.displayTitle);
  if (input.trackCount > 0) {
    const ids = input.unidentifiedCount > 0 ? ` (${input.unidentifiedCount} ID)` : "";
    parts.push(
      `Tracklist of ${name}: ${input.trackCount} ${input.trackCount === 1 ? "track" : "tracks"}${ids}.`,
    );
  } else {
    parts.push(`${name} DJ set.`);
  }
  const genreSentence =
    input.genres && input.genres.length > 0
      ? `${listFormatter.format(input.genres.slice(0, 2))}.`
      : null;
  // Up to three track names, as many as fit next to the genre.
  const room = MAX_DESCRIPTION - (genreSentence ? genreSentence.length + 1 : 0);
  for (let n = Math.min(3, input.topTracks?.length ?? 0); n > 0; n -= 1) {
    const sentence = `With ${listFormatter.format(input.topTracks!.slice(0, n))}.`;
    if (`${parts.join(" ")} ${sentence}`.length <= room) {
      parts.push(sentence);
      break;
    }
  }
  if (genreSentence) parts.push(genreSentence);
  const played = setOccasionSentence({ ...input, displayTitle: name });
  if (played) parts.push(played);
  const platformNames = [...new Set(input.platforms)].map((id) => setPlatforms[id].name);
  if (platformNames.length > 0) parts.push(`Listen on ${listFormatter.format(platformNames)}.`);
  parts.push("See every track with its time.");

  let description = "";
  for (const part of parts) {
    const next = description ? `${description} ${part}` : part;
    // Skip a part that doesn't fit, but keep trying the shorter ones after it.
    if (next.length > MAX_DESCRIPTION) continue;
    description = next;
  }
  return description || `${name} Tracklist`.slice(0, MAX_DESCRIPTION);
}

/* ---------- Indexability ---------- */

export const MIN_TRACKS_FOR_INDEXING = 5;
/** A set added without a recording (title and tracklist only) needs a fuller tracklist. */
export const MIN_TRACKS_WITHOUT_SOURCE = 10;

export type IndexabilityInput = {
  visibility: "draft" | "published" | "unlisted" | "removed";
  isMerged: boolean;
  performerCount: number;
  sourceCount: number;
  entries: readonly { artist: string | null; title: string | null; identification: string }[];
};

/**
 * Whether a published set page is good enough for search engines. Drafts, unlisted,
 * removed, merged (duplicate), empty and thin pages are not indexed.
 */
export function evaluateSetIndexability(input: IndexabilityInput): {
  indexable: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  if (input.visibility !== "published") reasons.push("The set isn't published.");
  if (input.isMerged) reasons.push("The set was merged into another set (duplicate).");
  if (input.performerCount === 0) reasons.push("No performer.");
  const named = input.entries.filter(
    (e) => e.identification !== "unidentified" && e.artist && e.title,
  ).length;
  if (input.sourceCount === 0 && named < MIN_TRACKS_WITHOUT_SOURCE) {
    reasons.push(
      `No source to listen to: a tracklist alone needs at least ${MIN_TRACKS_WITHOUT_SOURCE} named tracks.`,
    );
  }
  if (named < MIN_TRACKS_FOR_INDEXING) {
    reasons.push(
      `Thin tracklist: ${named} of at least ${MIN_TRACKS_FOR_INDEXING} tracks have an artist and a title.`,
    );
  }
  return { indexable: reasons.length === 0, reasons };
}

/* ---------- Thumbnails ---------- */

const THUMBNAIL_HOSTS = [/^i\.ytimg\.com$/, /^i\d\.sndcdn\.com$/, /^thumbnailer\.mixcloud\.com$/];

/** Only https thumbnails served by the platforms' own image hosts may be shown. */
export function isAllowedThumbnail(url: string | null | undefined): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      !parsed.port &&
      THUMBNAIL_HOSTS.some((host) => host.test(parsed.hostname))
    );
  } catch {
    return false;
  }
}

/* ---------- Embedded players ---------- */

const YOUTUBE_ID = /^[A-Za-z0-9_-]{6,20}$/;

/**
 * Official embed URL for a source, or null. Built from validated ids only — never from free
 * text — so it can't be turned into an arbitrary iframe.
 *
 * `autoplay`: the set page loads the embed only when the visitor presses Play (or a time in
 * the tracklist), so it should start straight away. Pages never load a player by themselves.
 */
export function embedUrlFor(
  platform: SetPlatformId,
  sourceUrl: string,
  externalId: string,
  options: { autoplay?: boolean } = {},
): string | null {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const play = options.autoplay === true;
  switch (platform) {
    case "youtube": {
      const id = url.searchParams.get("v") ?? externalId;
      if (!YOUTUBE_ID.test(id)) return null;
      return `https://www.youtube-nocookie.com/embed/${id}${play ? "?autoplay=1&playsinline=1&enablejsapi=1" : ""}`;
    }
    case "soundcloud": {
      if (url.hostname !== "soundcloud.com" && url.hostname !== "on.soundcloud.com") return null;
      return `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.toString())}&auto_play=${play}&visual=true`;
    }
    case "mixcloud": {
      if (url.hostname !== "www.mixcloud.com" && url.hostname !== "mixcloud.com") return null;
      return `https://www.mixcloud.com/widget/iframe/?hide_cover=1${play ? "&autoplay=1" : ""}&feed=${encodeURIComponent(url.pathname)}`;
    }
  }
}

/** Player-bar data for a set: its embeddable sources (null when none can be embedded). */
export function playableSet(set: {
  slug: string;
  title: string;
  performers: string[];
  sources: {
    platform: SetPlatformId;
    url: string;
    externalId: string;
    thumbnailUrl: string | null;
  }[];
}): PlayableSet | null {
  const sources: PlayableSource[] = set.sources.flatMap((source) => {
    const embedUrl = embedUrlFor(source.platform, source.url, source.externalId, {
      autoplay: true,
    });
    return embedUrl
      ? [
          {
            platform: source.platform,
            platformName: setPlatforms[source.platform].name,
            url: source.url,
            embedUrl,
          },
        ]
      : [];
  });
  if (sources.length === 0) return null;
  return {
    slug: set.slug,
    title: set.title,
    performers: set.performers.join(", "),
    thumbnailUrl:
      set.sources.map((s) => s.thumbnailUrl).find((url) => isAllowedThumbnail(url)) ?? null,
    sources,
  };
}

/** Link that opens a YouTube source at a given second (for timestamps in the tracklist). */
export function youtubeTimeLink(sourceUrl: string, seconds: number): string | null {
  try {
    const url = new URL(sourceUrl);
    const id = url.searchParams.get("v");
    if (!id || !YOUTUBE_ID.test(id)) return null;
    return `https://www.youtube.com/watch?v=${id}&t=${Math.max(0, Math.floor(seconds))}s`;
  } catch {
    return null;
  }
}

/* ---------- Structured data ---------- */

/** Serialises JSON-LD for a <script> tag without allowing it to close the tag (XSS). */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export type SetJsonLdInput = {
  url: string;
  siteUrl: string;
  displayTitle: string;
  performers: readonly string[];
  publishedAt: Date | null;
  image: string | null;
  /** Named tracks of the tracklist (not IDs), with their track page when it is public. */
  tracks: readonly { artist: string | null; title: string; url?: string | null }[];
  /** Genre names. */
  genres?: readonly string[];
  /** Where and when it was played, from the set record (left out when unknown). */
  performance?: {
    name: string | null;
    startDate: string | null;
    place: { name: string; city: string | null; countryCode: string | null } | null;
  };
};

/** MusicPlaylist + BreadcrumbList with confirmed data only (call for published pages only). */
export function buildSetJsonLd(input: SetJsonLdInput): Record<string, unknown>[] {
  const playlist: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "MusicPlaylist",
    name: setPageHeading(input.displayTitle),
    url: input.url,
  };
  if (input.performers.length > 0) {
    playlist.byArtist = input.performers.map((name) => ({ "@type": "MusicGroup", name }));
  }
  if (input.publishedAt) playlist.datePublished = input.publishedAt.toISOString();
  const show = input.performance;
  if (show && (show.name || show.startDate || show.place)) {
    // The recording was made at this performance (schema.org CreativeWork.recordedAt).
    playlist.recordedAt = {
      "@type": "MusicEvent",
      name: show.name ?? setPageHeading(input.displayTitle).replace(/ Tracklist$/, ""),
      ...(show.startDate ? { startDate: show.startDate } : {}),
      ...(show.place
        ? {
            location: {
              "@type": "Place",
              name: show.place.name,
              ...(show.place.city || show.place.countryCode
                ? {
                    address: {
                      "@type": "PostalAddress",
                      ...(show.place.city ? { addressLocality: show.place.city } : {}),
                      ...(show.place.countryCode ? { addressCountry: show.place.countryCode } : {}),
                    },
                  }
                : {}),
            },
          }
        : {}),
    };
  }
  if (isAllowedThumbnail(input.image)) playlist.image = input.image;
  if (input.genres && input.genres.length > 0) playlist.genre = [...input.genres];
  if (input.tracks.length > 0) {
    playlist.numTracks = input.tracks.length;
    playlist.track = input.tracks.map((track) => ({
      "@type": "MusicRecording",
      name: track.title,
      ...(track.artist ? { byArtist: { "@type": "MusicGroup", name: track.artist } } : {}),
      ...(track.url ? { url: track.url } : {}),
    }));
  }

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: input.siteUrl },
      { "@type": "ListItem", position: 2, name: "DJ Sets", item: `${input.siteUrl}/sets` },
      {
        "@type": "ListItem",
        position: 3,
        name: setPageHeading(input.displayTitle),
        item: input.url,
      },
    ],
  };
  return [playlist, breadcrumbs];
}
