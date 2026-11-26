import type { SetPlatformId } from "../../features/dj-sets/platforms";
import type { SafeFetchOptions } from "./safe-fetch";
import type { TrackProposal } from "../../features/set-editor/tracklist-parser";

/**
 * What a platform tells us about an upload. All of it is data from a third party:
 * it is shown to the editor as a suggestion and stored as-is in set_sources,
 * never copied into public names without a person's decision.
 */
export type SourceMetadata = {
  platform: SetPlatformId;
  /** Stable platform id of the upload — used to block importing the same upload twice. */
  externalId: string;
  canonicalUrl: string;
  title: string | null;
  description: string | null;
  uploader: string | null;
  /** Platform id of the uploader's account (used to recognise the uploader's own comments). */
  uploaderId: string | null;
  durationSeconds: number | null;
  /** ISO 8601. */
  uploadedAt: string | null;
  /** Day it was played, when the platform knows it (YouTube livestream start, recording date). */
  recordedOn?: string | null;
  thumbnailUrl: string | null;
  /** Tracklist published by the platform itself, if any (e.g. Mixcloud sections). */
  platformTracklist: TrackProposal[];
};

/** A public comment under the upload. User-generated: only ever a source of proposals. */
export type SourceComment = {
  author: string | null;
  text: string;
  /** Written by the account that uploaded the set (most trustworthy comment). */
  byUploader: boolean;
};

export type ImportErrorReason =
  "not_found" | "unavailable" | "unsupported" | "blocked" | "bad_response" | "network";

export class ImportError extends Error {
  constructor(
    readonly reason: ImportErrorReason,
    message: string,
  ) {
    super(message);
    this.name = "ImportError";
  }
}

export type AdapterContext = {
  /** Fetch settings (transport is injected in tests). */
  fetchOptions: Omit<SafeFetchOptions, "allowedHosts">;
  youtubeApiKey?: string;
};

/** One platform. New platforms are added by writing another adapter and registering it. */
export type SourceAdapter = {
  platform: SetPlatformId;
  /** Hosts this adapter may call — nothing else is ever contacted. */
  allowedHosts: ReadonlySet<string>;
  /** Stable id from the URL alone, when the URL contains it (no network). */
  externalIdFromUrl(url: URL): string | null;
  canonicalUrl(url: URL): string;
  fetchMetadata(url: URL, context: AdapterContext): Promise<SourceMetadata>;
  /** Public comments, when the platform offers them through an official API. */
  fetchComments?(
    url: URL,
    context: AdapterContext,
    metadata: SourceMetadata,
  ): Promise<SourceComment[]>;
};
