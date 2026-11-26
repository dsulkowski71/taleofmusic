import { z } from "zod";
import { safeFetchJson } from "../safe-fetch";
import { ImportError, type SourceAdapter, type SourceComment, type SourceMetadata } from "../types";

const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/;

function videoIdFromUrl(url: URL): string | null {
  let id: string | null = null;
  if (url.hostname === "youtu.be") id = url.pathname.split("/").filter(Boolean)[0] ?? null;
  else if (url.pathname === "/watch") id = url.searchParams.get("v");
  else {
    const [first, second] = url.pathname.split("/").filter(Boolean);
    if (first === "live" && second) id = second;
  }
  return id && VIDEO_ID.test(id) ? id : null;
}

/** ISO 8601 duration ("PT1H2M3S") → seconds. */
export function parseIsoDuration(value: string): number | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(value);
  if (!match) return null;
  const [, d, h, m, s] = match.map((part) => (part ? Number(part) : 0));
  const total = (d ?? 0) * 86400 + (h ?? 0) * 3600 + (m ?? 0) * 60 + (s ?? 0);
  return total > 0 ? total : null;
}

/** "2026-03-28T22:00:00Z" → "2026-03-28". */
function dayOf(value: string | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

const httpsUrl = z.url({ protocol: /^https$/ });

const oembedSchema = z.object({
  title: z.string().max(500),
  author_name: z.string().max(300).optional(),
  thumbnail_url: httpsUrl.optional().catch(undefined),
});

const thumbnailSchema = z.object({ url: httpsUrl }).optional();
const apiSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        snippet: z.object({
          title: z.string().max(500),
          description: z.string().max(20_000).optional(),
          channelTitle: z.string().max(300).optional(),
          channelId: z.string().max(100).optional(),
          publishedAt: z.string().optional(),
          thumbnails: z
            .object({ maxres: thumbnailSchema, high: thumbnailSchema, medium: thumbnailSchema })
            .partial()
            .optional(),
        }),
        contentDetails: z.object({ duration: z.string() }).partial().optional(),
        liveStreamingDetails: z
          .object({ actualStartTime: z.string().optional() })
          .optional()
          .catch(undefined),
        recordingDetails: z
          .object({ recordingDate: z.string().optional() })
          .optional()
          .catch(undefined),
      }),
    )
    .max(1),
});

const commentsSchema = z.object({
  items: z
    .array(
      z.object({
        snippet: z.object({
          topLevelComment: z.object({
            snippet: z.object({
              textOriginal: z.string().max(10_000).optional(),
              textDisplay: z.string().max(10_000).optional(),
              authorDisplayName: z.string().max(300).optional(),
              authorChannelId: z.object({ value: z.string().max(100) }).optional(),
            }),
          }),
        }),
      }),
    )
    .max(100),
});

export const youtubeAdapter: SourceAdapter = {
  platform: "youtube",
  allowedHosts: new Set(["www.youtube.com", "www.googleapis.com"]),

  externalIdFromUrl: videoIdFromUrl,

  canonicalUrl(url) {
    const id = videoIdFromUrl(url);
    return id ? `https://www.youtube.com/watch?v=${id}` : url.toString();
  },

  async fetchMetadata(url, context): Promise<SourceMetadata> {
    const id = videoIdFromUrl(url);
    if (!id) throw new ImportError("unsupported", "This YouTube link has no video id.");
    const canonicalUrl = `https://www.youtube.com/watch?v=${id}`;
    const fetchOptions = { ...context.fetchOptions, allowedHosts: this.allowedHosts };

    if (context.youtubeApiKey) {
      const endpoint = new URL("https://www.googleapis.com/youtube/v3/videos");
      endpoint.searchParams.set(
        "part",
        "snippet,contentDetails,liveStreamingDetails,recordingDetails",
      );
      endpoint.searchParams.set("id", id);
      endpoint.searchParams.set("key", context.youtubeApiKey);
      const { status, json } = await safeFetchJson(endpoint.toString(), fetchOptions);
      if (status !== 200)
        throw new ImportError("unavailable", "YouTube did not return this video.");
      const parsed = apiSchema.safeParse(json);
      if (!parsed.success)
        throw new ImportError("bad_response", "YouTube returned unexpected data.");
      const item = parsed.data.items[0];
      if (!item) throw new ImportError("not_found", "This video doesn't exist or isn't public.");
      const thumbs = item.snippet.thumbnails;
      return {
        platform: "youtube",
        externalId: id,
        canonicalUrl,
        title: item.snippet.title,
        description: item.snippet.description ?? null,
        uploader: item.snippet.channelTitle ?? null,
        uploaderId: item.snippet.channelId ?? null,
        durationSeconds: item.contentDetails?.duration
          ? parseIsoDuration(item.contentDetails.duration)
          : null,
        uploadedAt: item.snippet.publishedAt ?? null,
        recordedOn: dayOf(
          item.liveStreamingDetails?.actualStartTime ?? item.recordingDetails?.recordingDate,
        ),
        thumbnailUrl: thumbs?.maxres?.url ?? thumbs?.high?.url ?? thumbs?.medium?.url ?? null,
        platformTracklist: [],
      };
    }

    const endpoint = new URL("https://www.youtube.com/oembed");
    endpoint.searchParams.set("format", "json");
    endpoint.searchParams.set("url", canonicalUrl);
    const { status, json } = await safeFetchJson(endpoint.toString(), fetchOptions);
    if (status === 401 || status === 403 || status === 404) {
      throw new ImportError(
        "not_found",
        "This video doesn't exist, isn't public or can't be embedded.",
      );
    }
    if (status !== 200) throw new ImportError("unavailable", "YouTube didn't respond as expected.");
    const parsed = oembedSchema.safeParse(json);
    if (!parsed.success) throw new ImportError("bad_response", "YouTube returned unexpected data.");
    return {
      platform: "youtube",
      externalId: id,
      canonicalUrl,
      title: parsed.data.title,
      description: null,
      uploader: parsed.data.author_name ?? null,
      uploaderId: null,
      durationSeconds: null,
      uploadedAt: null,
      thumbnailUrl: parsed.data.thumbnail_url ?? null,
      platformTracklist: [],
    };
  },

  /** Top comments (YouTube Data API — needs a key). Comments switched off → no comments. */
  async fetchComments(url, context, metadata): Promise<SourceComment[]> {
    const id = videoIdFromUrl(url);
    if (!id || !context.youtubeApiKey) return [];
    const endpoint = new URL("https://www.googleapis.com/youtube/v3/commentThreads");
    endpoint.searchParams.set("part", "snippet");
    endpoint.searchParams.set("videoId", id);
    endpoint.searchParams.set("maxResults", "100");
    endpoint.searchParams.set("order", "relevance");
    endpoint.searchParams.set("textFormat", "plainText");
    endpoint.searchParams.set("key", context.youtubeApiKey);
    const { status, json } = await safeFetchJson(endpoint.toString(), {
      ...context.fetchOptions,
      allowedHosts: this.allowedHosts,
      maxBytes: 2_000_000,
    });
    if (status !== 200) return [];
    const parsed = commentsSchema.safeParse(json);
    if (!parsed.success) return [];
    return parsed.data.items.map(({ snippet }) => {
      const comment = snippet.topLevelComment.snippet;
      return {
        author: comment.authorDisplayName ?? null,
        text: comment.textOriginal ?? comment.textDisplay ?? "",
        byUploader: Boolean(
          metadata.uploaderId && comment.authorChannelId?.value === metadata.uploaderId,
        ),
      };
    });
  },
};
