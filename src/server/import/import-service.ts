import { parseSetUrl, setPlatforms, type SetPlatformId } from "../../features/dj-sets/platforms";
import { mixcloudAdapter } from "./adapters/mixcloud";
import { soundcloudAdapter } from "./adapters/soundcloud";
import { youtubeAdapter } from "./adapters/youtube";
import { BlockedRequestError } from "./network-guard";
import type { Transport } from "./safe-fetch";
import { parseTracklistFromText, type TrackProposal } from "./tracklist-parser";
import { ImportError, type SourceAdapter, type SourceMetadata } from "./types";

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
  proposalOrigin: "platform_tracklist" | "description" | "none";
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
export async function importFromUrl(input: string, deps: ImportDeps): Promise<ImportOutcome> {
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
      preview: { source, proposals: [], proposalOrigin: "none", notes, metadataFetched: false },
    };
  }

  if (parsed.platform === "youtube" && !deps.youtubeApiKey) {
    notes.push(
      "Only the title was loaded from YouTube — its description and chapters need an API key.",
    );
  }

  let proposals = source.platformTracklist;
  let proposalOrigin: ImportPreview["proposalOrigin"] =
    proposals.length > 0 ? "platform_tracklist" : "none";
  if (proposals.length === 0) {
    proposals = parseTracklistFromText(source.description);
    if (proposals.length > 0) proposalOrigin = "description";
  }
  if (proposals.length === 0)
    notes.push("No tracklist was found in the source. Add tracks by hand.");

  return { ok: true, preview: { source, proposals, proposalOrigin, notes, metadataFetched: true } };
}
