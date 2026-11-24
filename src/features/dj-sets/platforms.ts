/**
 * Recognises links to DJ sets on supported platforms.
 *
 * Pure parsing only — this module never fetches the URL. Server-side fetching
 * (with SSRF protection) belongs to the import feature.
 */

export const setPlatforms = {
  youtube: {
    name: "YouTube",
    hosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"],
  },
  soundcloud: {
    name: "SoundCloud",
    hosts: ["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com", "on.soundcloud.com"],
  },
  mixcloud: {
    name: "Mixcloud",
    hosts: ["mixcloud.com", "www.mixcloud.com", "m.mixcloud.com"],
  },
} as const;

export type SetPlatformId = keyof typeof setPlatforms;

export const supportedPlatformNames = Object.values(setPlatforms).map((p) => p.name);

/** "YouTube, SoundCloud or Mixcloud" */
export const supportedPlatformsLabel = new Intl.ListFormat("en-GB", {
  type: "disjunction",
}).format(supportedPlatformNames);

export type SetUrlResult =
  | { ok: true; platform: SetPlatformId; url: string }
  | { ok: false; reason: "invalid_url" | "unsupported_platform" | "not_a_set_page" };

const MAX_URL_LENGTH = 2048;

/** Parses text into a URL, adding https:// when the person pasted a bare domain. */
function toUrl(input: string): URL | null {
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > MAX_URL_LENGTH || /\s/.test(trimmed)) return null;
  const withProtocol = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withProtocol);
  } catch {
    return null;
  }
}

function findPlatform(hostname: string): SetPlatformId | null {
  const host = hostname.toLowerCase();
  for (const [id, platform] of Object.entries(setPlatforms)) {
    if ((platform.hosts as readonly string[]).includes(host)) return id as SetPlatformId;
  }
  return null;
}

/** True when the path can point at a single recording rather than a home or search page. */
function looksLikeSetPage(platform: SetPlatformId, url: URL): boolean {
  const segments = url.pathname.split("/").filter(Boolean);
  switch (platform) {
    case "youtube":
      if (url.hostname === "youtu.be") return segments.length === 1;
      if (url.pathname === "/watch") return Boolean(url.searchParams.get("v"));
      return segments[0] === "live" && segments.length === 2;
    case "soundcloud":
      if (url.hostname === "on.soundcloud.com") return segments.length === 1;
      return segments.length >= 2;
    case "mixcloud":
      return segments.length >= 2;
  }
}

/** Checks whether `input` is a link to a set on a supported platform. */
export function parseSetUrl(input: string): SetUrlResult {
  const url = toUrl(input);
  if (!url || (url.protocol !== "https:" && url.protocol !== "http:")) {
    return { ok: false, reason: "invalid_url" };
  }
  if (url.username || url.password || url.port) return { ok: false, reason: "invalid_url" };

  const platform = findPlatform(url.hostname);
  if (!platform) return { ok: false, reason: "unsupported_platform" };
  if (!looksLikeSetPage(platform, url)) return { ok: false, reason: "not_a_set_page" };

  url.protocol = "https:";
  url.hash = "";
  return { ok: true, platform, url: url.toString() };
}

/** True when the text looks like a link (so the person meant to paste a URL, not search). */
export function looksLikeUrl(input: string): boolean {
  const trimmed = input.trim();
  if (/^https?:\/\//i.test(trimmed)) return true;
  return /^(www\.)?[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}\/\S*$/i.test(trimmed);
}
