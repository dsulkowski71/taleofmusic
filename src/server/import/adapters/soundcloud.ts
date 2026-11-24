import { z } from "zod";
import { safeFetchJson } from "../safe-fetch";
import { ImportError, type SourceAdapter, type SourceMetadata } from "../types";

function pathId(url: URL): string | null {
  if (url.hostname === "on.soundcloud.com") return null; // short link: id comes from the oEmbed answer
  const [user, track, ...rest] = url.pathname.split("/").filter(Boolean);
  if (!user || !track || rest.length > 0 || track === "sets") return null;
  return `${user.toLowerCase()}/${track.toLowerCase()}`;
}

/** SoundCloud's numeric track id, found in the player URL that oEmbed returns. */
export function trackIdFromEmbedHtml(html: string): string | null {
  const decoded = html.replace(/%2F/gi, "/").replace(/%3A/gi, ":");
  const match = /api\.soundcloud\.com\/tracks\/(?:soundcloud:tracks:)?(\d{1,20})/.exec(decoded);
  return match?.[1] ?? null;
}

const oembedSchema = z.object({
  title: z.string().max(500),
  author_name: z.string().max(300).optional(),
  description: z.string().max(20_000).nullable().optional(),
  thumbnail_url: z
    .url({ protocol: /^https$/ })
    .optional()
    .catch(undefined),
  html: z.string().max(5_000).optional(),
});

export const soundcloudAdapter: SourceAdapter = {
  platform: "soundcloud",
  allowedHosts: new Set(["soundcloud.com"]),

  externalIdFromUrl(url) {
    // Path ids are only used as a fallback; the numeric track id is preferred (see fetchMetadata).
    return pathId(url);
  },

  canonicalUrl(url) {
    const copy = new URL(url);
    copy.search = "";
    copy.hash = "";
    copy.hostname =
      copy.hostname === "m.soundcloud.com" || copy.hostname === "www.soundcloud.com"
        ? "soundcloud.com"
        : copy.hostname;
    return copy.toString().replace(/\/$/, "");
  },

  async fetchMetadata(url, context): Promise<SourceMetadata> {
    const [, second] = url.pathname.split("/").filter(Boolean);
    if (second === "sets") {
      throw new ImportError(
        "unsupported",
        "SoundCloud playlists can't be added — link to a single set.",
      );
    }
    const canonicalUrl = this.canonicalUrl(url);
    const endpoint = new URL("https://soundcloud.com/oembed");
    endpoint.searchParams.set("format", "json");
    endpoint.searchParams.set("url", canonicalUrl);
    const { status, json } = await safeFetchJson(endpoint.toString(), {
      ...context.fetchOptions,
      allowedHosts: this.allowedHosts,
    });
    if (status === 403 || status === 404) {
      throw new ImportError("not_found", "This track doesn't exist or isn't public.");
    }
    if (status !== 200)
      throw new ImportError("unavailable", "SoundCloud didn't respond as expected.");
    const parsed = oembedSchema.safeParse(json);
    if (!parsed.success)
      throw new ImportError("bad_response", "SoundCloud returned unexpected data.");

    const trackId = parsed.data.html ? trackIdFromEmbedHtml(parsed.data.html) : null;
    const externalId = trackId ? `track:${trackId}` : pathId(url);
    if (!externalId)
      throw new ImportError("unsupported", "Couldn't identify this SoundCloud track.");

    return {
      platform: "soundcloud",
      externalId,
      canonicalUrl,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      uploader: parsed.data.author_name ?? null,
      uploaderId: null,
      durationSeconds: null,
      uploadedAt: null,
      thumbnailUrl: parsed.data.thumbnail_url ?? null,
      platformTracklist: [],
    };
  },
};
