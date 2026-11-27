import { parseSetUrl, setPlatforms, type SetPlatformId } from "../../features/dj-sets/platforms";
import { mixcloudTwinTracklist } from "./mixcloud-twin";
import { mixcloudAdapter } from "./adapters/mixcloud";
import { soundcloudAdapter } from "./adapters/soundcloud";
import { youtubeAdapter } from "./adapters/youtube";
import { BlockedRequestError } from "./network-guard";
import type { Transport } from "./safe-fetch";
import {
  parseTracklistFromText,
  tracklistScore,
  type TrackProposal,
} from "../../features/set-editor/tracklist-parser";
import { ImportError, type SourceAdapter, type SourceComment, type SourceMetadata } from "./types";

/** Registered platforms. Adding a platform = adding an adapter here (and its URL rules). */
export const adapters: Record<SetPlatformId, SourceAdapter> = {
  youtube: youtubeAdapter,
  soundcloud: soundcloudAdapter,
  mixcloud: mixcloudAdapter,
};

export type ImportPreview = {
  source: SourceMetadata;
  /** Suggested tracklist — every entry is a proposal for the editor to check. */
  proposals: TrackProposal[];
  /** Where the proposals came from, for the editor's information. */
  proposalOrigin: "platform_tracklist" | "description" | "comment" | "pasted" | "none";
  /** Author of the comment the tracklist was taken from. */
  proposalAuthor: string | null;
  /** Plain-English notes shown in the editor (what could not be fetched and why). */
  notes: string[];
  /** False when only the link was used (fetching disabled or failed). */
  metadataFetched: boolean;
};

export type ImportOutcome = { ok: true; preview: ImportPreview } | { ok: false; message: string };

type ImportDeps = {
  fetchEnabled: boolean;
  youtubeApiKey?: string;
  transport?: Transport;
};

const LINK_ERRORS = {
  invalid_url: "That link doesn't look complete. Copy it again from the address bar.",
  unsupported_platform: "Only YouTube, SoundCloud and Mixcloud links can be added.",
  not_a_set_page: "Paste the link to a single set, not a profile or home page.",
} as const;

/** Source data built from the link alone, used when nothing can be fetched. */
function linkOnlySource(platform: SetPlatformId, url: URL): SourceMetadata | null {
  const adapter = adapters[platform];
  const externalId = adapter.externalIdFromUrl(url);
  if (!externalId) return null;
  return {
    platform,
    externalId,
    canonicalUrl: adapter.canonicalUrl(url),
    title: null,
    description: null,
    uploader: null,
    uploaderId: null,
    durationSeconds: null,
    uploadedAt: null,
    thumbnailUrl: null,
    platformTracklist: [],
  };
}

/**
 * URL → platform → allowed metadata → tracklist proposals.
 * Nothing is saved here; the editor shows the result for a person to correct.
 */
/** What the importer saw, for diagnosing missed tracklists (maintenance only). */
export type ImportTrace = {
  commentCount: number;
  descriptionLength: number;
  candidates: {
    origin: string;
    author: string | null;
    tracks: number;
    named: number;
    score: number;
  }[];
  metadataError: string | null;
  /** The longest comments (start of each), to see what a missed tracklist looks like. */
  longComments?: string[];
  /** The Mixcloud upload whose tracklist was used, if any. */
  mixcloudTwin?: string;
  mixcloudSearch?: string[];
};

export async function importFromUrl(
  input: string,
  deps: ImportDeps,
  trace?: ImportTrace,
): Promise<ImportOutcome> {
  const parsed = parseSetUrl(input);
  if (!parsed.ok) return { ok: false, message: LINK_ERRORS[parsed.reason] };
  const url = new URL(parsed.url);
  const adapter = adapters[parsed.platform];
  const platformName = setPlatforms[parsed.platform].name;
  const notes: string[] = [];

  let source: SourceMetadata | null = null;
  if (deps.fetchEnabled) {
    try {
      source = await adapter.fetchMetadata(url, {
        fetchOptions: { transport: deps.transport },
        youtubeApiKey: deps.youtubeApiKey,
      });
    } catch (error) {
      if (
        error instanceof ImportError &&
        (error.reason === "not_found" || error.reason === "unsupported")
      ) {
        return { ok: false, message: error.message };
      }
      if (trace) trace.metadataError = error instanceof Error ? error.message : String(error);
      if (error instanceof BlockedRequestError) {
        console.warn(`[import] blocked request for ${parsed.platform}: ${error.reason}`);
      } else if (!(error instanceof ImportError)) {
        console.error("[import] metadata fetch failed", error);
      }
      notes.push(`${platformName} details couldn't be loaded right now. Fill in the set by hand.`);
    }
  } else {
    notes.push("Loading details from platforms is switched off. Fill in the set by hand.");
  }

  if (!source) {
    source = linkOnlySource(parsed.platform, url);
    if (!source) return { ok: false, message: LINK_ERRORS.not_a_set_page };
    return {
      ok: true,
      preview: {
        source,
        proposals: [],
        proposalOrigin: "none",
        proposalAuthor: null,
        notes,
        metadataFetched: false,
      },
    };
  }

  if (parsed.platform === "youtube" && !deps.youtubeApiKey) {
    notes.push(
      "Only the title was loaded from YouTube — its description, chapters and comments need an API key.",
    );
  }

  let comments: SourceComment[] = [];
  // A full tracklist in the description or the platform's own: comments aren't needed (and on
  // YouTube each read costs quota).
  const enoughAlready =
    source.platformTracklist.length >= 8 ||
    parseTracklistFromText(source.description, { origin: "description" }).length >= 8;
  if (adapter.fetchComments && !enoughAlready) {
    try {
      comments = await adapter.fetchComments(
        url,
        { fetchOptions: { transport: deps.transport }, youtubeApiKey: deps.youtubeApiKey },
        source,
      );
    } catch (error) {
      if (trace)
        trace.metadataError = `comments: ${error instanceof Error ? error.message : String(error)}`;
      if (!(error instanceof BlockedRequestError || error instanceof ImportError)) {
        console.error("[import] comments fetch failed", error);
      }
    }
  }

  let best = pickBestTracklist(source, comments, trace);
  // No tracklist here: the same recording on Mixcloud often has one.
  if (
    best.proposals.length < 8 &&
    parsed.platform !== "mixcloud" &&
    (parsed.platform !== "youtube" || deps.youtubeApiKey)
  ) {
    try {
      const debug: string[] = [];
      const twin = await mixcloudTwinTracklist(
        source,
        (twinSource, twinComments) => pickBestTracklist(twinSource, twinComments),
        { transport: deps.transport },
        debug,
      );
      if (trace) trace.mixcloudSearch = debug;
      if (twin && twin.proposals.length > best.proposals.length) {
        best = { origin: "platform_tracklist", author: null, proposals: twin.proposals, score: 0 };
        notes.push(`The tracklist was taken from the same set on Mixcloud: ${twin.url}`);
        if (trace) trace.mixcloudTwin = twin.url;
      }
    } catch (error) {
      if (trace)
        trace.mixcloudTwin = `error: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  if (trace) {
    trace.commentCount = comments.length;
    trace.longComments = [...comments]
      .sort((a, b) => b.text.length - a.text.length)
      .slice(0, 6)
      .map((c) => c.text.slice(0, 700));
    trace.descriptionLength = source.description?.length ?? 0;
  }
  if (best.origin === "comment") {
    notes.push(
      `The tracklist was taken from a comment${best.author ? ` by ${best.author}` : ""}. Comments can be wrong — check every track.`,
    );
  }
  if (best.proposals.length === 0) {
    notes.push(
      "No tracklist was found in the source or its comments. Paste one or add tracks by hand.",
    );
  }

  return {
    ok: true,
    preview: {
      source,
      proposals: best.proposals,
      proposalOrigin: best.origin,
      proposalAuthor: best.author,
      notes,
      metadataFetched: true,
    },
  };
}

type Candidate = {
  origin: ImportPreview["proposalOrigin"];
  author: string | null;
  proposals: TrackProposal[];
  score: number;
};

/**
 * Chooses the most complete tracklist among the platform's own tracklist, the description
 * and the comments. The uploader's comments get a small bonus; ties go to the platform,
 * then the description. Whatever wins is still only a set of proposals.
 */
export function pickBestTracklist(
  source: SourceMetadata,
  comments: readonly SourceComment[],
  trace?: ImportTrace,
): Candidate {
  const candidates: Candidate[] = [];
  if (source.platformTracklist.length > 0) {
    candidates.push({
      origin: "platform_tracklist",
      author: null,
      proposals: source.platformTracklist,
      score: tracklistScore(source.platformTracklist) + 0.3,
    });
  }
  const fromDescription = parseTracklistFromText(source.description, { origin: "description" });
  if (fromDescription.length > 0) {
    candidates.push({
      origin: "description",
      author: null,
      proposals: fromDescription,
      score: tracklistScore(fromDescription) + 0.2,
    });
  }
  for (const comment of comments) {
    const proposals = parseTracklistFromText(comment.text, { origin: "comment" });
    if (proposals.length < 3) continue; // a comment needs at least three tracks to count as a tracklist
    candidates.push({
      origin: "comment",
      author: comment.author,
      proposals,
      score: tracklistScore(proposals) * (comment.byUploader ? 1.1 : 1),
    });
  }
  // Long tracklists are often posted in several comments by the same person: read them together.
  const byAuthor = new Map<string, string[]>();
  for (const comment of comments) {
    if (!comment.author) continue;
    byAuthor.set(comment.author, [...(byAuthor.get(comment.author) ?? []), comment.text]);
  }
  for (const [author, texts] of byAuthor) {
    if (texts.length < 2) continue;
    const proposals = parseTracklistFromText(texts.join("\n\n"), { origin: "comment" });
    if (proposals.length < 3) continue;
    const timed = proposals.every((p) => p.startSeconds !== null);
    const ordered = timed
      ? [...proposals].sort((a, b) => (a.startSeconds ?? 0) - (b.startSeconds ?? 0))
      : proposals;
    candidates.push({
      origin: "comment",
      author,
      proposals: ordered,
      score: tracklistScore(ordered) * 0.95,
    });
  }
  const [best] = candidates.sort((a, b) => b.score - a.score);
  if (trace) {
    trace.candidates = candidates.slice(0, 12).map((c) => ({
      origin: c.origin,
      author: c.author,
      tracks: c.proposals.length,
      named: c.proposals.filter((p) => p.artist && p.title).length,
      score: c.score,
    }));
  }
  return best ?? { origin: "none", author: null, proposals: [], score: 0 };
}
