import { setPlatforms, type SetPlatformId } from "@/features/dj-sets/platforms";

/**
 * SEO rules for DJ set pages. Pure functions — unit tested.
 *
 * Example (project rule):
 *   display title  "Agents Of Time – AME Club Brazil"
 *   H1             "Agents Of Time – AME Club Brazil Tracklist"
 *   SEO title      "Agents Of Time AME Club Brazil Tracklist"   (no brand, no dashes)
 */

const TITLE_SEPARATORS = /\s+[-–—|:·•]\s+/g;
const TRACKLIST_SUFFIX = /\s+tracklist$/i;

/** Display title with a trailing "Tracklist" removed (so it is never doubled). */
function baseTitle(displayTitle: string): string {
  return displayTitle.trim().replace(TRACKLIST_SUFFIX, "");
}

export function setPageHeading(displayTitle: string): string {
  return `${baseTitle(displayTitle)} Tracklist`;
}

export function setSeoTitle(displayTitle: string): string {
  const flat = baseTitle(displayTitle).replace(TITLE_SEPARATORS, " ").replace(/\s+/g, " ").trim();
  return `${flat} Tracklist`;
}

const listFormatter = new Intl.ListFormat("en-GB", { type: "conjunction" });

const MAX_DESCRIPTION = 160;

const dayFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const fold = (value: string) =>
  value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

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
  if (input.sourceCount === 0) reasons.push("No source to listen to.");
  const named = input.entries.filter(
    (e) => e.identification !== "unidentified" && e.artist && e.title,
  ).length;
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
 * Official embed URL for a source, or null. Never autoplays: the visitor presses play.
 * Built from validated ids only —
 * never from free text — so it can't be turned into an arbitrary iframe.
 */
export function embedUrlFor(
  platform: SetPlatformId,
  sourceUrl: string,
  externalId: string,
): string | null {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  switch (platform) {
    case "youtube": {
      const id = url.searchParams.get("v") ?? externalId;
      return YOUTUBE_ID.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    case "soundcloud": {
      if (url.hostname !== "soundcloud.com" && url.hostname !== "on.soundcloud.com") return null;
      return `https://w.soundcloud.com/player/?url=${encodeURIComponent(url.toString())}&auto_play=false&visual=true`;
    }
    case "mixcloud": {
      if (url.hostname !== "www.mixcloud.com" && url.hostname !== "mixcloud.com") return null;
      return `https://www.mixcloud.com/widget/iframe/?hide_cover=1&feed=${encodeURIComponent(url.pathname)}`;
    }
  }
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
  /** Only tracks confirmed by an editor (identified or officially confirmed). */
  confirmedTracks: readonly { artist: string | null; title: string }[];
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
  if (input.confirmedTracks.length > 0) {
    playlist.numTracks = input.confirmedTracks.length;
    playlist.track = input.confirmedTracks.map((track) => ({
      "@type": "MusicRecording",
      name: track.title,
      ...(track.artist ? { byArtist: { "@type": "MusicGroup", name: track.artist } } : {}),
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
