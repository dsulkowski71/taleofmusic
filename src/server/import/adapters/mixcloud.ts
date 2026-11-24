import { z } from "zod";
import { safeFetchJson } from "../safe-fetch";
import {
  proposalFromParts,
  type TrackProposal,
} from "../../../features/set-editor/tracklist-parser";
import { ImportError, type SourceAdapter, type SourceComment, type SourceMetadata } from "../types";

const SEGMENT = /^[A-Za-z0-9_.%-]{1,200}$/;

function decodeSegment(value: string): string | null {
  try {
    const decoded = decodeURIComponent(value);
    return decoded.includes("/") ? null : decoded;
  } catch {
    return null;
  }
}

/** [user, show] decoded from "/user/show/", or null when the path is not a single show. */
function pathParts(url: URL): [string, string] | null {
  const [rawUser, rawShow, ...rest] = url.pathname.split("/").filter(Boolean);
  if (!rawUser || !rawShow || rest.length > 0) return null;
  if (!SEGMENT.test(rawUser) || !SEGMENT.test(rawShow)) return null;
  const user = decodeSegment(rawUser);
  const show = decodeSegment(rawShow);
  return user && show ? [user, show] : null;
}

const sectionSchema = z.object({
  start_time: z.number().int().nonnegative().nullable().optional(),
  track: z
    .object({
      name: z.string().max(300).optional(),
      artist: z.object({ name: z.string().max(300).optional() }).optional(),
    })
    .optional(),
});

const cloudcastSchema = z.object({
  key: z.string().max(500),
  url: z.url({ protocol: /^https$/ }).optional(),
  name: z.string().max(500),
  description: z.string().max(20_000).nullable().optional(),
  created_time: z.string().optional(),
  audio_length: z.number().int().positive().nullable().optional(),
  pictures: z
    .object({ extra_large: z.url({ protocol: /^https$/ }).optional() })
    .partial()
    .optional()
    .catch(undefined),
  user: z
    .object({ name: z.string().max(300).optional(), username: z.string().max(200).optional() })
    .optional(),
  sections: z.array(sectionSchema).max(500).optional().catch(undefined),
});

const commentsSchema = z.object({
  data: z
    .array(
      z.object({
        comment: z.string().max(10_000),
        user: z
          .object({
            name: z.string().max(300).optional(),
            username: z.string().max(200).optional(),
          })
          .optional(),
      }),
    )
    .max(100),
});

export const mixcloudAdapter: SourceAdapter = {
  platform: "mixcloud",
  allowedHosts: new Set(["api.mixcloud.com"]),

  externalIdFromUrl(url) {
    const parts = pathParts(url);
    return parts ? `${parts[0].toLowerCase()}/${parts[1].toLowerCase()}` : null;
  },

  canonicalUrl(url) {
    const parts = pathParts(url);
    return parts
      ? `https://www.mixcloud.com/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}/`
      : url.toString();
  },

  async fetchMetadata(url, context): Promise<SourceMetadata> {
    const parts = pathParts(url);
    if (!parts)
      throw new ImportError("unsupported", "This Mixcloud link doesn't point to a single show.");
    const [user, show] = parts;
    const endpoint = `https://api.mixcloud.com/${encodeURIComponent(user)}/${encodeURIComponent(show)}/`;
    const { status, json } = await safeFetchJson(endpoint, {
      ...context.fetchOptions,
      allowedHosts: this.allowedHosts,
    });
    if (status === 404)
      throw new ImportError("not_found", "This show doesn't exist or isn't public.");
    if (status !== 200)
      throw new ImportError("unavailable", "Mixcloud didn't respond as expected.");
    const parsed = cloudcastSchema.safeParse(json);
    if (!parsed.success)
      throw new ImportError("bad_response", "Mixcloud returned unexpected data.");
    const data = parsed.data;

    const platformTracklist: TrackProposal[] = [];
    for (const section of data.sections ?? []) {
      const proposal = proposalFromParts({
        startSeconds: section.start_time ?? null,
        artist: section.track?.artist?.name ?? null,
        title: section.track?.name ?? null,
      });
      if (proposal) platformTracklist.push(proposal);
    }

    return {
      platform: "mixcloud",
      externalId: `${user.toLowerCase()}/${show.toLowerCase()}`,
      canonicalUrl: this.canonicalUrl(url),
      title: data.name,
      description: data.description ?? null,
      uploader: data.user?.name ?? null,
      uploaderId: data.user?.username ?? user,
      durationSeconds: data.audio_length ?? null,
      uploadedAt: data.created_time ?? null,
      thumbnailUrl: data.pictures?.extra_large ?? null,
      platformTracklist,
    };
  },

  /** Public comments from the Mixcloud API (no key needed). */
  async fetchComments(url, context, metadata): Promise<SourceComment[]> {
    const parts = pathParts(url);
    if (!parts) return [];
    const endpoint = `https://api.mixcloud.com/${encodeURIComponent(parts[0])}/${encodeURIComponent(parts[1])}/comments/?limit=100`;
    const { status, json } = await safeFetchJson(endpoint, {
      ...context.fetchOptions,
      allowedHosts: this.allowedHosts,
      maxBytes: 2_000_000,
    });
    if (status !== 200) return [];
    const parsed = commentsSchema.safeParse(json);
    if (!parsed.success) return [];
    const uploader = metadata.uploaderId?.toLowerCase() ?? null;
    return parsed.data.data.map((item) => ({
      author: item.user?.name ?? item.user?.username ?? null,
      text: item.comment,
      byUploader: Boolean(uploader && item.user?.username?.toLowerCase() === uploader),
    }));
  },
};
