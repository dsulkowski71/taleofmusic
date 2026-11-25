/**
 * Where a track can be heard or bought. Links added by members are checked by a moderator;
 * search links are generated from the artist and title (no data from those services is stored).
 */

export const MEDIA_PLATFORMS = [
  "beatport",
  "spotify",
  "apple_music",
  "youtube",
  "soundcloud",
  "bandcamp",
  "traxsource",
] as const;
export type MediaPlatform = (typeof MEDIA_PLATFORMS)[number];

export const mediaPlatformNames: Record<MediaPlatform, string> = {
  beatport: "Beatport",
  spotify: "Spotify",
  apple_music: "Apple Music",
  youtube: "YouTube",
  soundcloud: "SoundCloud",
  bandcamp: "Bandcamp",
  traxsource: "Traxsource",
};

/** Accepted hosts per platform (exact names; Bandcamp artists use their own subdomain). */
function platformOf(hostname: string): MediaPlatform | null {
  const host = hostname.toLowerCase();
  if (host === "www.beatport.com" || host === "beatport.com") return "beatport";
  if (host === "open.spotify.com") return "spotify";
  if (host === "music.apple.com") return "apple_music";
  if (
    ["www.youtube.com", "youtube.com", "music.youtube.com", "youtu.be", "m.youtube.com"].includes(
      host,
    )
  )
    return "youtube";
  if (host === "soundcloud.com" || host === "on.soundcloud.com") return "soundcloud";
  if (host === "bandcamp.com" || /^[a-z0-9-]+\.bandcamp\.com$/.test(host)) return "bandcamp";
  if (host === "www.traxsource.com" || host === "traxsource.com") return "traxsource";
  return null;
}

export type MediaLinkCheck =
  { ok: true; platform: MediaPlatform; url: string } | { ok: false; message: string };

/**
 * Accepts only https links to a known music service, without credentials, and returns a
 * cleaned address (no tracking parameters, no fragment). Never fetched by the server.
 */
export function checkMediaLink(input: string): MediaLinkCheck {
  const value = input.trim();
  if (!value) return { ok: false, message: "Paste a link to the track." };
  if (value.length > 500) return { ok: false, message: "That link is too long." };
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return { ok: false, message: "Paste a full link, starting with https://" };
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) {
    return { ok: false, message: "Use a plain https:// link." };
  }
  const platform = platformOf(url.hostname);
  if (!platform) {
    return {
      ok: false,
      message: `Use a link from ${MEDIA_PLATFORMS.map((p) => mediaPlatformNames[p]).join(", ")}.`,
    };
  }
  if (url.pathname === "/" || url.pathname === "") {
    return { ok: false, message: "Link to the track itself, not the site's home page." };
  }
  // Keep only what identifies the track (YouTube's v=), drop tracking parameters.
  const keep = platform === "youtube" ? url.searchParams.get("v") : null;
  url.search = keep ? `?v=${encodeURIComponent(keep)}` : "";
  url.hash = "";
  return { ok: true, platform, url: url.toString() };
}

/** Search pages for "artist title" on each service — generated, never stored. */
export function searchLinks(
  artist: string | null,
  title: string | null,
): { platform: MediaPlatform; name: string; url: string }[] {
  const query = [artist, title]
    .filter((v) => v && v.trim())
    .join(" ")
    .trim();
  if (!query || !title) return [];
  const q = encodeURIComponent(query);
  const urls: Record<MediaPlatform, string> = {
    beatport: `https://www.beatport.com/search?q=${q}`,
    spotify: `https://open.spotify.com/search/${q}`,
    apple_music: `https://music.apple.com/search?term=${q}`,
    youtube: `https://www.youtube.com/results?search_query=${q}`,
    soundcloud: `https://soundcloud.com/search?q=${q}`,
    bandcamp: `https://bandcamp.com/search?q=${q}`,
    traxsource: `https://www.traxsource.com/search?term=${q}`,
  };
  return MEDIA_PLATFORMS.map((platform) => ({
    platform,
    name: mediaPlatformNames[platform],
    url: urls[platform],
  }));
}
