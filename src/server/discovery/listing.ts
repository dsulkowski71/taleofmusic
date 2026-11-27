import { z } from "zod";
import { safeFetch, safeFetchJson, type Transport } from "@/server/import/safe-fetch";

/**
 * The latest uploads of a watched channel or profile, through each platform's public,
 * official interfaces: YouTube Data API (uploads playlist), Mixcloud API, SoundCloud oEmbed +
 * the profile's RSS feed.
 */

export type Upload = {
  url: string;
  title: string;
  /** Seconds, when the listing says (else checked later from the upload itself). */
  durationSeconds: number | null;
  /** When it was uploaded, if the listing says. */
  publishedAt: Date | null;
};

export type ListingDeps = { youtubeApiKey?: string; transport?: Transport };

export class ListingError extends Error {}

const YT_HOSTS = new Set(["www.googleapis.com"]);
const MC_HOSTS = new Set(["api.mixcloud.com"]);
const SC_HOSTS = new Set(["soundcloud.com", "feeds.soundcloud.com"]);

const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const USERNAME = /^[A-Za-z0-9_.-]{1,100}$/;

/** "@cercle", a channel URL or "UC…" → the YouTube channel id. */
export async function resolveYoutubeChannel(input: string, deps: ListingDeps): Promise<string> {
  const value = input.trim();
  const fromUrl = /youtube\.com\/(?:channel\/(UC[\w-]{22})|(@[\w.-]+))/.exec(value);
  const id = fromUrl?.[1] ?? (CHANNEL_ID.test(value) ? value : null);
  if (id) return id;
  const handle = fromUrl?.[2] ?? (value.startsWith("@") ? value : `@${value}`);
  if (!/^@[\w.-]{2,100}$/.test(handle)) throw new ListingError("That isn't a YouTube channel.");
  if (!deps.youtubeApiKey) throw new ListingError("A YouTube API key is needed.");
  const endpoint = new URL("https://www.googleapis.com/youtube/v3/channels");
  endpoint.searchParams.set("part", "id");
  endpoint.searchParams.set("forHandle", handle);
  endpoint.searchParams.set("key", deps.youtubeApiKey);
  const { json } = await safeFetchJson(endpoint.toString(), {
    allowedHosts: YT_HOSTS,
    transport: deps.transport,
  });
  const found = z
    .object({ items: z.array(z.object({ id: z.string() })).optional() })
    .safeParse(json);
  const channelId = found.success ? found.data.items?.[0]?.id : undefined;
  if (!channelId || !CHANNEL_ID.test(channelId)) throw new ListingError("Channel not found.");
  return channelId;
}

/** "https://www.mixcloud.com/Cercle/" or "Cercle" → "cercle" (same for SoundCloud). */
export function usernameFrom(input: string, host: "mixcloud.com" | "soundcloud.com"): string {
  let value = input.trim();
  try {
    const url = new URL(value);
    if (url.hostname.replace(/^(www|m)\./, "") === host) {
      value = url.pathname.split("/").filter(Boolean)[0] ?? "";
    }
  } catch {
    // Not a link: a bare username.
  }
  value = value.replace(/^@/, "");
  if (!USERNAME.test(value)) throw new ListingError("That isn't a profile name or link.");
  return value.toLowerCase();
}

const playlistSchema = z.object({
  items: z
    .array(
      z.object({
        snippet: z.object({
          title: z.string().max(500),
          publishedAt: z.string().optional(),
          resourceId: z.object({ videoId: z.string().regex(/^[\w-]{6,20}$/) }),
        }),
      }),
    )
    .default([]),
});

async function youtubeUploads(channelId: string, deps: ListingDeps, limit: number) {
  if (!deps.youtubeApiKey) throw new ListingError("A YouTube API key is needed.");
  const endpoint = new URL("https://www.googleapis.com/youtube/v3/playlistItems");
  endpoint.searchParams.set("part", "snippet");
  endpoint.searchParams.set("playlistId", `UU${channelId.slice(2)}`);
  endpoint.searchParams.set("maxResults", String(limit));
  endpoint.searchParams.set("key", deps.youtubeApiKey);
  const { status, json } = await safeFetchJson(endpoint.toString(), {
    allowedHosts: YT_HOSTS,
    transport: deps.transport,
  });
  if (status !== 200) throw new ListingError(`YouTube answered ${status}.`);
  const parsed = playlistSchema.safeParse(json);
  if (!parsed.success) throw new ListingError("YouTube returned unexpected data.");
  // Lengths of all of them in one more call, so clips are skipped without reading each one.
  const ids = parsed.data.items.map((item) => item.snippet.resourceId.videoId);
  const lengths = await youtubeLengths(ids, deps.youtubeApiKey, deps.transport).catch(
    () => new Map<string, number>(),
  );
  return parsed.data.items.map((item) => ({
    url: `https://www.youtube.com/watch?v=${item.snippet.resourceId.videoId}`,
    title: item.snippet.title,
    durationSeconds: lengths.get(item.snippet.resourceId.videoId) ?? null,
    publishedAt: dateOf(item.snippet.publishedAt),
  }));
}

const cloudcastsSchema = z.object({
  data: z
    .array(
      z.object({
        url: z.url({ protocol: /^https$/ }),
        name: z.string().max(500),
        audio_length: z.number().int().nullable().optional(),
        created_time: z.string().optional(),
      }),
    )
    .default([]),
});

async function mixcloudUploads(username: string, deps: ListingDeps, limit: number) {
  const endpoint = `https://api.mixcloud.com/${encodeURIComponent(username)}/cloudcasts/?limit=${limit}`;
  const { status, json } = await safeFetchJson(endpoint, {
    allowedHosts: MC_HOSTS,
    transport: deps.transport,
  });
  if (status === 404) throw new ListingError("Mixcloud profile not found.");
  if (status !== 200) throw new ListingError(`Mixcloud answered ${status}.`);
  const parsed = cloudcastsSchema.safeParse(json);
  if (!parsed.success) throw new ListingError("Mixcloud returned unexpected data.");
  return parsed.data.data
    .filter((c) => new URL(c.url).hostname === "www.mixcloud.com")
    .map((c) => ({
      url: c.url,
      title: c.name,
      durationSeconds: c.audio_length ?? null,
      publishedAt: dateOf(c.created_time),
    }));
}

/** Lengths (seconds) of up to 50 YouTube videos, in one call. */
export async function youtubeLengths(
  ids: string[],
  apiKey: string,
  transport?: Transport,
): Promise<Map<string, number>> {
  const lengths = new Map<string, number>();
  if (ids.length === 0) return lengths;
  const videos = new URL("https://www.googleapis.com/youtube/v3/videos");
  videos.searchParams.set("part", "contentDetails");
  videos.searchParams.set("id", ids.slice(0, 50).join(","));
  videos.searchParams.set("key", apiKey);
  const answer = await safeFetchJson(videos.toString(), { allowedHosts: YT_HOSTS, transport });
  const list = z
    .object({
      items: z
        .array(
          z.object({
            id: z.string(),
            contentDetails: z.object({ duration: z.string() }).partial(),
          }),
        )
        .default([]),
    })
    .safeParse(answer.json);
  for (const video of list.success ? list.data.items : []) {
    const seconds = isoDuration(video.contentDetails.duration);
    if (seconds !== null) lengths.set(video.id, seconds);
  }
  return lengths;
}

/** "PT1H2M3S" → 3723. */
function isoDuration(value: string | undefined): number | null {
  const m = value ? /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(value) : null;
  if (!m) return null;
  return (
    Number(m[1] ?? 0) * 86400 +
    Number(m[2] ?? 0) * 3600 +
    Number(m[3] ?? 0) * 60 +
    Number(m[4] ?? 0)
  );
}

function dateOf(value: string | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value.trim());
  return Number.isNaN(date.getTime()) ? null : date;
}

const decode = (value: string) =>
  value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();

/** RSS items of a SoundCloud profile feed → uploads. */
export function soundcloudFeedItems(xml: string, limit: number): Upload[] {
  const items: Upload[] = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const link = /<link>([\s\S]*?)<\/link>/.exec(item ?? "")?.[1];
    const title = /<title>([\s\S]*?)<\/title>/.exec(item ?? "")?.[1];
    const duration = /<itunes:duration>([\d:]+)<\/itunes:duration>/.exec(item ?? "")?.[1];
    const pubDate = /<pubDate>([\s\S]*?)<\/pubDate>/.exec(item ?? "")?.[1];
    if (!link || !title) continue;
    let url: URL;
    try {
      url = new URL(decode(link));
    } catch {
      continue;
    }
    if (url.protocol !== "https:" || url.hostname !== "soundcloud.com") continue;
    const seconds = duration
      ? duration.split(":").reduce((total, part) => total * 60 + Number(part), 0)
      : null;
    items.push({
      url: url.toString(),
      title: decode(title),
      durationSeconds: seconds || null,
      publishedAt: dateOf(pubDate),
    });
    if (items.length >= limit) break;
  }
  return items;
}

async function soundcloudUploads(username: string, deps: ListingDeps, limit: number) {
  const oembed = new URL("https://soundcloud.com/oembed");
  oembed.searchParams.set("format", "json");
  oembed.searchParams.set("url", `https://soundcloud.com/${username}`);
  const { status, json } = await safeFetchJson(oembed.toString(), {
    allowedHosts: SC_HOSTS,
    transport: deps.transport,
  });
  if (status !== 200) throw new ListingError("SoundCloud profile not found.");
  const html = z.object({ html: z.string().max(5000) }).safeParse(json);
  const userId = html.success
    ? /api\.soundcloud\.com\/users\/(\d{1,20})/.exec(
        html.data.html.replace(/%2F/gi, "/").replace(/%3A/gi, ":"),
      )?.[1]
    : undefined;
  if (!userId) throw new ListingError("Couldn't read the SoundCloud profile.");
  const feed = await safeFetch(
    `https://feeds.soundcloud.com/users/soundcloud:users:${userId}/sounds.rss`,
    { allowedHosts: SC_HOSTS, transport: deps.transport, maxBytes: 3_000_000 },
  );
  if (feed.status !== 200) throw new ListingError("This SoundCloud profile has no public feed.");
  return soundcloudFeedItems(feed.body, limit);
}

export async function latestUploads(
  source: { platform: "youtube" | "soundcloud" | "mixcloud"; handle: string },
  deps: ListingDeps,
  limit = 15,
): Promise<Upload[]> {
  if (source.platform === "youtube") return youtubeUploads(source.handle, deps, limit);
  if (source.platform === "mixcloud") return mixcloudUploads(source.handle, deps, limit);
  return soundcloudUploads(source.handle, deps, limit);
}
